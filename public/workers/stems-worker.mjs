/*
  Separación de stems de MUTE (corre en un Worker, así la página no se traba).
  - Modelo: HTDemucs (Meta, licencia MIT) exportado a ONNX por demucs-web. Separa voz, batería, bajo y resto.
  - Motor: ONNX Runtime Web. Usa la placa de video (WebGPU) si el navegador la tiene; si no, el procesador (WASM).
  - El modelo (~172 MB) se baja una sola vez y queda guardado en el dispositivo (Cache Storage "mute-stems-v1").
  - Pensado para que entre en la memoria de un celu: el modelo no se duplica, los stems salen en 16 bits
    y el tema no se copia entero en float (ver separateInt16 en /vendor/demucs-web-1.0.2/processor.js).
  - Todo pasa en el dispositivo de cada persona: no hay servidor ni costo por uso.

  Este archivo NO pasa por el armado de Next (vive en /public) a propósito: el minificador ya rompió
  una vez una librería de audio que se arma como texto. Mensajes:
    → { type: "separate", left: Float32Array, right: Float32Array, mobile: boolean, lite: boolean, safe: boolean }
      lite: versión liviana del celu (voz + instrumental). safe: sin placa de video (si antes se cerró).
    ← { type: "stage", stage: "motor" | "descargando" | "preparando" | "separando", progress } ... { type: "done", seconds, gpu }
    → { type: "mix", gains: { vocals, drums, bass, other } }   ← { type: "mixed", wav }
    → { type: "stem", name }                                   ← { type: "stem", name, wav }
    → { type: "clear" }
  Errores: ← { type: "error", message }
*/

const ORT_VERSION = "1.31.1";
const ORT_SOURCES = [
  `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`,
  `https://unpkg.com/onnxruntime-web@${ORT_VERSION}/dist/`,
];
/** Compu: HTDemucs, 4 stems, la mejor calidad (~172 MB, necesita bastante memoria). */
const MODEL_URL = "https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx";
/** Celu: UVR MDX-Net Inst HQ 3, voz e instrumental (~67 MB, entra en la memoria de un iPhone). */
const LITE_URL = "https://huggingface.co/seanghay/uvr_models/resolve/main/UVR-MDX-NET-Inst_HQ_3.onnx";
const CACHE = "mute-stems-v1";
const SAMPLE_RATE = 44100;
const NAMES = ["vocals", "drums", "bass", "other", "instrumental"];

let ort = null;
let processor = null;
let processorMobile = null;
/** Stems del último tema separado, en 16 bits intercalados (L R L R…): la mitad de memoria que en float. */
let stems = null;
let frames = 0;

const post = (msg, transfer) => self.postMessage(msg, transfer ?? []);

/* Diagnóstico temporal: cada paso va directo al servidor (si Safari cierra la página, igual queda). */
let diagRun = "";
let diagStart = Date.now();
function diag(step, extra = {}) {
  try {
    const body = JSON.stringify({ run: diagRun, ms: Date.now() - diagStart, where: "worker", step, ...extra });
    fetch("/api/diag", { method: "POST", body, keepalive: true }).catch(() => {});
  } catch {
    /* nada */
  }
}
let lastDiagStage = "";
let lastDiagPct = -1;
const stage = (name, progress = 0) => {
  post({ type: "stage", stage: name, progress });
  const pct = Math.floor(progress * 4) * 25; // cada 25 %
  if (name !== lastDiagStage || pct !== lastDiagPct) {
    lastDiagStage = name;
    lastDiagPct = pct;
    diag(`etapa:${name}`, { pct });
  }
};

async function loadOrt() {
  if (ort) return ort;
  let lastError;
  for (const base of ORT_SOURCES) {
    try {
      diag("ort-importando", { base });
      const mod = await import(`${base}ort.webgpu.bundle.min.mjs`);
      diag("ort-ok");
      mod.env.wasm.wasmPaths = base;
      // Sin aislamiento entre orígenes el navegador no deja usar varios hilos: uno solo, sin avisos.
      if (!self.crossOriginIsolated) mod.env.wasm.numThreads = 1;
      mod.env.logLevel = "error";
      ort = mod;
      return ort;
    } catch (e) {
      lastError = e;
    }
  }
  throw new Error(`No se pudo cargar el motor de IA (${lastError?.message ?? "sin conexión"})`);
}

/** Cuenta los bytes que pasan, para la barra de progreso. */
function counting(body, total) {
  let loaded = 0;
  let lastReport = 0;
  return body.pipeThrough(
    new TransformStream({
      transform(chunk, controller) {
        loaded += chunk.byteLength;
        const now = Date.now();
        if (now - lastReport > 150) {
          lastReport = now;
          stage("descargando", Math.min(0.99, loaded / total));
        }
        controller.enqueue(chunk);
      },
    }),
  );
}

/**
 * Baja el modelo con barra de progreso, o lo saca del dispositivo si ya estaba.
 * Para no tener el modelo dos veces en memoria (eso cerraba Safari en el iPhone), la descarga va
 * directo al disco y después se lee una sola vez.
 */
async function loadModelBuffer(url, approx) {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(url);
    if (hit) {
      stage("descargando", 1);
      const buf = await hit.arrayBuffer();
      diag("modelo-de-cache", { bytes: buf.byteLength });
      return buf;
    }
  } catch {
    cache = null; // sin Cache Storage (modo privado, etc.): se baja igual, sin guardar
  }

  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`No se pudo bajar el modelo (${res.status})`);
  const total = Number(res.headers.get("Content-Length")) || approx;
  const body = counting(res.body, total);

  if (cache) {
    try {
      await cache.put(url, new Response(body, { headers: { "Content-Type": "application/octet-stream" } }));
      const saved = await cache.match(url);
      if (saved) {
        stage("descargando", 1);
        const buf = await saved.arrayBuffer();
        diag("modelo-guardado-y-leido", { bytes: buf.byteLength });
        return buf;
      }
    } catch (e) {
      diag("cache-put-fallo", { message: String(e?.message ?? e) });
      // Sin lugar para guardarlo: se baja de nuevo directo a memoria (pasa solo esta vez).
      const again = await fetch(url);
      if (!again.ok || !again.body) throw new Error(`No se pudo bajar el modelo (${again.status})`);
      const buf = await new Response(counting(again.body, total)).arrayBuffer();
      stage("descargando", 1);
      return buf;
    }
  }
  const buf = await new Response(body).arrayBuffer();
  stage("descargando", 1);
  return buf;
}

async function getProcessor(mobile) {
  if (processor && processorMobile === mobile) return processor;
  stage("motor");
  const ortMod = await loadOrt();
  const { DemucsProcessor } = await import("/vendor/demucs-web-1.0.2/index.js");
  const model = await loadModelBuffer(MODEL_URL, 172_000_000);
  stage("preparando");
  const hasGpu = !!self.navigator?.gpu && !!(await self.navigator.gpu.requestAdapter().catch(() => null));
  const make = (providers) =>
    new DemucsProcessor({
      ort: ortMod,
      sessionOptions: {
        executionProviders: providers,
        graphOptimizationLevel: "all",
        // En el celu, menos memoria reservada de antemano (si no, Safari puede cerrar la pestaña).
        enableCpuMemArena: !mobile,
        enableMemPattern: !mobile,
      },
      onProgress: ({ progress }) => stage("separando", progress),
    });
  let p = make(hasGpu ? ["webgpu", "wasm"] : ["wasm"]);
  diag("sesion-creando", { gpu: hasGpu, bytes: model.byteLength, full: true });
  try {
    await p.loadModel(model);
    diag("sesion-ok", { full: true });
  } catch (e) {
    if (!hasGpu) throw e;
    // La placa de video no pudo con el modelo: se usa el procesador.
    p = make(["wasm"]);
    await p.loadModel(model);
  }
  processor = p;
  processorMobile = mobile;
  processor.gpu = hasGpu;
  return processor;
}

/** WAV estéreo de 16 bits a 44,1 kHz con los samples ya intercalados. */
function wavFromInt16(samples) {
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const v = new DataView(buf);
  const text = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + dataBytes, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 2, true); // estéreo
  v.setUint32(24, SAMPLE_RATE, true);
  v.setUint32(28, SAMPLE_RATE * 4, true);
  v.setUint16(32, 4, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, dataBytes, true);
  new Int16Array(buf, 44).set(samples);
  return buf;
}

function mix(gains) {
  const out = new Int16Array(frames * 2);
  const active = NAMES.filter((n) => stems[n]).map((n) => [stems[n], Math.max(0, Math.min(2, gains?.[n] ?? 1))]).filter(([, g]) => g > 0);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (const [data, g] of active) s += data[i] * g;
    out[i] = s > 32767 ? 32767 : s < -32768 ? -32768 : s;
  }
  return wavFromInt16(out);
}

/* ---------- Versión liviana (celu) ---------- */
let lite = null; // { session, providers }

async function getLite(safe) {
  const want = safe ? "wasm" : "auto";
  if (lite && lite.want === want) return lite;
  stage("motor");
  const ortMod = await loadOrt();
  const mod = await import("/workers/mdx-lite.mjs");
  const model = await loadModelBuffer(LITE_URL, 67_000_000);
  stage("preparando");
  const hasGpu = !safe && !!self.navigator?.gpu && !!(await self.navigator.gpu.requestAdapter().catch(() => null));
  const options = (providers) => ({
    executionProviders: providers,
    graphOptimizationLevel: "all",
    enableCpuMemArena: false,
    enableMemPattern: false,
  });
  let session;
  let gpu = hasGpu;
  diag("sesion-creando", { gpu: hasGpu, bytes: model.byteLength });
  try {
    session = await ortMod.InferenceSession.create(model, options(hasGpu ? ["webgpu", "wasm"] : ["wasm"]));
  } catch (e) {
    diag("sesion-fallo", { message: String(e?.message ?? e) });
    if (!hasGpu) throw e;
    session = await ortMod.InferenceSession.create(model, options(["wasm"]));
    gpu = false;
  }
  diag("sesion-ok", { inputs: session.inputNames, outputs: session.outputNames, gpu });
  lite = { session, gpu, want, mod, ort: ortMod };
  return lite;
}

let runCount = 0;
async function separateLiteMode(left, right, safe) {
  runCount = 0;
  let l = await getLite(safe);
  const { DIMF, DIMT } = l.mod.LITE;
  const run = async (spec) => {
    const feeds = { [l.session.inputNames[0]]: new l.ort.Tensor("float32", spec, [1, 4, DIMF, DIMT]) };
    let res;
    diag("run", { n: ++runCount });
    try {
      res = await l.session.run(feeds);
    } catch (e) {
      // Si la placa de video falla a mitad de camino, se sigue con el procesador.
      if (!l.gpu) throw e;
      lite = null;
      l = await getLite(true);
      stage("separando");
      res = await l.session.run({ [l.session.inputNames[0]]: new l.ort.Tensor("float32", spec, [1, 4, DIMF, DIMT]) });
    }
    const tensor = res[l.session.outputNames[0]];
    const data = tensor.data instanceof Float32Array ? tensor.data : Float32Array.from(tensor.data);
    const copy = data.slice();
    for (const name of l.session.outputNames) res[name].dispose?.();
    return copy;
  };
  stage("separando", 0);
  const t0 = performance.now();
  stems = await l.mod.separateLite(left, right, run, (p) => stage("separando", p));
  frames = left.length;
  post({ type: "done", seconds: (performance.now() - t0) / 1000, gpu: !!l.gpu });
}

async function separate({ left, right, mobile, lite: useLite, safe, runId, runStart }) {
  diagRun = runId ?? "";
  diagStart = runStart ?? Date.now();
  diag("worker-recibio", { samples: left.length, lite: !!useLite, safe: !!safe, gpuApi: !!self.navigator?.gpu });
  if (useLite) {
    // En el celu se libera el modelo grande si había quedado cargado (y se borra del disco: no se usa).
    processor = null;
    caches?.open(CACHE).then((c) => c.delete(MODEL_URL)).catch(() => {});
    stems = null;
    frames = 0;
    return separateLiteMode(left, right, safe);
  }
  lite = null;
  stems = null;
  frames = 0;
  const p = await getProcessor(mobile);
  stage("separando", 0);
  const t0 = performance.now();
  // Versión de poca memoria: devuelve los stems ya en 16 bits, sin copias del tema entero en float.
  stems = await p.separateInt16(left, right);
  frames = left.length;
  post({ type: "done", seconds: (performance.now() - t0) / 1000, gpu: !!p.gpu });
}

self.onmessage = async (e) => {
  const msg = e.data;
  try {
    if (msg.type === "separate") await separate(msg);
    else if (msg.type === "mix") {
      if (!stems) throw new Error("Primero hay que separar el tema");
      const wav = mix(msg.gains);
      post({ type: "mixed", id: msg.id, wav }, [wav]);
    } else if (msg.type === "stem") {
      if (!stems?.[msg.name]) throw new Error("Primero hay que separar el tema");
      const wav = wavFromInt16(stems[msg.name]);
      post({ type: "stem", name: msg.name, wav }, [wav]);
    } else if (msg.type === "clear") {
      stems = null;
      frames = 0;
    }
  } catch (err) {
    diag("error", { message: String(err?.message ?? err) });
    post({ type: "error", message: err?.message ?? String(err) });
  }
};
