/*
  Separación de stems de MUTE (corre en un Worker, así la página no se traba).
  - Modelo: HTDemucs (Meta, licencia MIT) exportado a ONNX por demucs-web. Separa voz, batería, bajo y resto.
  - Motor: ONNX Runtime Web. Usa la placa de video (WebGPU) si el navegador la tiene; si no, el procesador (WASM).
  - El modelo (~172 MB) se baja una sola vez y queda guardado en el dispositivo (Cache Storage "mute-stems-v1").
  - Todo pasa en el dispositivo de cada persona: no hay servidor ni costo por uso.

  Este archivo NO pasa por el armado de Next (vive en /public) a propósito: el minificador ya rompió
  una vez una librería de audio que se arma como texto. Mensajes:
    → { type: "separate", left: Float32Array, right: Float32Array, mobile: boolean }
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
const MODEL_URL = "https://huggingface.co/timcsy/demucs-web-onnx/resolve/main/htdemucs_embedded.onnx";
const CACHE = "mute-stems-v1";
const SAMPLE_RATE = 44100;
const NAMES = ["vocals", "drums", "bass", "other"];

let ort = null;
let processor = null;
let processorMobile = null;
/** Stems del último tema separado, en 16 bits intercalados (L R L R…): la mitad de memoria que en float. */
let stems = null;
let frames = 0;

const post = (msg, transfer) => self.postMessage(msg, transfer ?? []);
const stage = (name, progress = 0) => post({ type: "stage", stage: name, progress });

async function loadOrt() {
  if (ort) return ort;
  let lastError;
  for (const base of ORT_SOURCES) {
    try {
      const mod = await import(`${base}ort.webgpu.bundle.min.mjs`);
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

/** Baja el modelo con barra de progreso, o lo saca del dispositivo si ya estaba. */
async function loadModelBuffer() {
  let cache = null;
  try {
    cache = await caches.open(CACHE);
    const hit = await cache.match(MODEL_URL);
    if (hit) {
      stage("descargando", 1);
      return await hit.arrayBuffer();
    }
  } catch {
    cache = null; // sin Cache Storage (modo privado, etc.): se baja igual, sin guardar
  }

  const res = await fetch(MODEL_URL);
  if (!res.ok || !res.body) throw new Error(`No se pudo bajar el modelo (${res.status})`);
  const total = Number(res.headers.get("Content-Length")) || 172_000_000;
  const reader = res.body.getReader();
  const buffer = new Uint8Array(total);
  let loaded = 0;
  let chunks = null; // por si el servidor manda más de lo que dijo
  let lastReport = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!chunks && loaded + value.length <= buffer.length) buffer.set(value, loaded);
    else {
      chunks ??= [buffer.subarray(0, loaded)];
      chunks.push(value);
    }
    loaded += value.length;
    const now = Date.now();
    if (now - lastReport > 150) {
      lastReport = now;
      stage("descargando", Math.min(0.99, loaded / total));
    }
  }
  let model;
  if (chunks) {
    const out = new Uint8Array(loaded);
    let o = 0;
    for (const c of chunks) {
      out.set(c, o);
      o += c.length;
    }
    model = out.buffer;
  } else {
    model = loaded === buffer.length ? buffer.buffer : buffer.slice(0, loaded).buffer;
  }
  stage("descargando", 1);
  if (cache) {
    // Guardarlo puede fallar si el dispositivo no tiene lugar: la próxima vez se baja de nuevo.
    cache
      .put(MODEL_URL, new Response(model.slice(0), { headers: { "Content-Type": "application/octet-stream" } }))
      .catch(() => {});
  }
  return model;
}

async function getProcessor(mobile) {
  if (processor && processorMobile === mobile) return processor;
  stage("motor");
  const ortMod = await loadOrt();
  const { DemucsProcessor } = await import("/vendor/demucs-web-1.0.2/index.js");
  const model = await loadModelBuffer();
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
  try {
    await p.loadModel(model);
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

function toInt16Interleaved(left, right) {
  const out = new Int16Array(left.length * 2);
  for (let i = 0, j = 0; i < left.length; i++, j += 2) {
    const l = left[i] < -1 ? -1 : left[i] > 1 ? 1 : left[i];
    const r = right[i] < -1 ? -1 : right[i] > 1 ? 1 : right[i];
    out[j] = l < 0 ? l * 0x8000 : l * 0x7fff;
    out[j + 1] = r < 0 ? r * 0x8000 : r * 0x7fff;
  }
  return out;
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
  const active = NAMES.map((n) => [stems[n], Math.max(0, Math.min(2, gains?.[n] ?? 1))]).filter(([, g]) => g > 0);
  for (let i = 0; i < out.length; i++) {
    let s = 0;
    for (const [data, g] of active) s += data[i] * g;
    out[i] = s > 32767 ? 32767 : s < -32768 ? -32768 : s;
  }
  return wavFromInt16(out);
}

async function separate({ left, right, mobile }) {
  stems = null;
  frames = 0;
  const p = await getProcessor(mobile);
  stage("separando", 0);
  const t0 = performance.now();
  const result = await p.separate(left, right);
  const next = {};
  for (const name of NAMES) {
    next[name] = toInt16Interleaved(result[name].left, result[name].right);
    result[name] = null; // se libera la versión en float apenas se convierte
  }
  stems = next;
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
    post({ type: "error", message: err?.message ?? String(err) });
  }
};
