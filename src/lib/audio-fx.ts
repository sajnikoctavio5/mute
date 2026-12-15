"use client";

/*
  Efectos en vivo para el tema que suena (los usa el sinte 3D): filtro, eco y volumen.
  El reproductor registra su <audio>; la cadena de efectos se arma recién cuando alguien
  toca una perilla, así el resto de la app suena igual que siempre.

  Para pasar el audio por el navegador, el archivo tiene que permitirlo (CORS). Antes de enchufarlo
  se recarga el tema pidiéndolo así; si el archivo no lo permite, se vuelve atrás y no se aplica nada.
*/

type Graph = {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  /** Entrada de la cadena: acá se enchufa el cambio de tono cuando hace falta. */
  input: GainNode;
  pitch: AudioWorkletNode | null;
  filter: BiquadFilterNode;
  dry: GainNode;
  wet: GainNode;
  delay: DelayNode;
  feedback: GainNode;
  master: GainNode;
  analyser: AnalyserNode;
};

let audioEl: HTMLAudioElement | null = null;
let ctx: AudioContext | null = null;
let graph: Graph | null = null;
let enabling: Promise<boolean> | null = null;
const settings = { filter: 1, echo: 0, volume: 1 };

export function registerAudioElement(el: HTMLAudioElement | null) {
  audioEl = el;
}

/** El <audio> del reproductor (para el logo que late con el tema). */
export function getAudioElement() {
  return audioEl;
}

/** Nivel del audio de 0 a 1 si el sonido ya pasa por Web Audio (efectos o Editar tema); si no, null. */
let levelBuf: Uint8Array<ArrayBuffer> | null = null;
export function currentLevel(): number | null {
  if (!graph) return null;
  if (!levelBuf || levelBuf.length !== graph.analyser.fftSize) levelBuf = new Uint8Array(graph.analyser.fftSize);
  return readLevel(levelBuf);
}

/** Contexto de audio compartido (también lo usan las teclas del sinte). */
export function getAudioContext() {
  if (typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function apply() {
  if (!graph) return;
  const t = graph.ctx.currentTime;
  // Filtro pasa-bajos: 1 = abierto (sin filtrar), 0 = muy cerrado. Escala exponencial, como el oído.
  const freq = 180 * Math.pow(20000 / 180, settings.filter);
  graph.filter.frequency.setTargetAtTime(freq, t, 0.03);
  graph.filter.Q.setTargetAtTime(0.7 + (1 - settings.filter) * 6, t, 0.05);
  graph.wet.gain.setTargetAtTime(settings.echo * 0.7, t, 0.05);
  graph.feedback.gain.setTargetAtTime(settings.echo * 0.55, t, 0.05);
  graph.master.gain.setTargetAtTime(settings.volume, t, 0.03);
}

/** Recarga el tema actual pidiéndolo con CORS. Resuelve true si cargó bien. */
function reloadWithCors(el: HTMLAudioElement) {
  return new Promise<boolean>((resolve) => {
    if (
      el.crossOrigin === "anonymous" ||
      !el.src ||
      el.src.startsWith("blob:")
    ) {
      el.crossOrigin = "anonymous";
      return resolve(true);
    }
    const src = el.src;
    const time = el.currentTime;
    const wasPlaying = !el.paused;
    const done = (ok: boolean) => {
      el.removeEventListener("canplay", onOk);
      el.removeEventListener("error", onErr);
      resolve(ok);
    };
    const onOk = () => {
      el.currentTime = time;
      if (wasPlaying) void el.play().catch(() => {});
      done(true);
    };
    const onErr = () => {
      // El archivo no deja pasar el audio por el navegador: se vuelve como estaba.
      el.removeAttribute("crossorigin");
      el.src = src;
      el.currentTime = time;
      if (wasPlaying) void el.play().catch(() => {});
      done(false);
    };
    el.addEventListener("canplay", onOk, { once: true });
    el.addEventListener("error", onErr, { once: true });
    // Si el navegador no carga nada (iPhone no carga sin play), no se queda esperando para siempre.
    setTimeout(() => {
      if (el.readyState < 2) onErr();
    }, 6000);
    el.crossOrigin = "anonymous";
    el.src = src;
    el.load();
  });
}

/** Enchufa el reproductor a la cadena de efectos (una sola vez). Devuelve false si no se pudo. */
export function enableFx(): Promise<boolean> {
  if (graph) return Promise.resolve(true);
  if (enabling) return enabling;
  enabling = (async () => {
    const el = audioEl;
    const ac = getAudioContext();
    if (!el || !ac) return false;
    // iPhone: que el procesador suene aunque el celu esté en silencio, como el <audio> normal.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = "playback";
    const ok = await reloadWithCors(el);
    if (!ok) return false;
    const source = ac.createMediaElementSource(el);
    const input = ac.createGain();
    const filter = ac.createBiquadFilter();
    filter.type = "lowpass";
    const dry = ac.createGain();
    const wet = ac.createGain();
    const delay = ac.createDelay(1.5);
    delay.delayTime.value = 0.32;
    const feedback = ac.createGain();
    const master = ac.createGain();
    const analyser = ac.createAnalyser();
    analyser.fftSize = 256;

    source.connect(input);
    input.connect(filter);
    filter.connect(dry);
    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    dry.connect(master);
    wet.connect(master);
    master.connect(analyser);
    analyser.connect(ac.destination);

    graph = { ctx: ac, source, input, pitch: null, filter, dry, wet, delay, feedback, master, analyser };
    apply();
    return true;
  })().finally(() => {
    enabling = null;
  });
  return enabling;
}

export function fxEnabled() {
  return !!graph;
}

export function setFx(next: Partial<typeof settings>) {
  Object.assign(settings, next);
  apply();
}

export function getFx() {
  return { ...settings };
}

/** Nivel de 0 a 1 de lo que suena (para el vúmetro). 0 si los efectos no están enchufados. */
export function readLevel(buffer: Uint8Array<ArrayBuffer>) {
  if (!graph) return 0;
  graph.analyser.getByteTimeDomainData(buffer);
  let sum = 0;
  for (let i = 0; i < buffer.length; i++) {
    const v = (buffer[i] - 128) / 128;
    sum += v * v;
  }
  return Math.min(1, Math.sqrt(sum / buffer.length) * 3);
}

/** Una nota corta y simple para las teclas del sinte (no pasa por el tema que suena). */
export function playNote(semitone: number) {
  const ac = getAudioContext();
  if (!ac) return;
  const t = ac.currentTime;
  const freq = 220 * Math.pow(2, semitone / 12); // La 3 + semitonos
  const osc = ac.createOscillator();
  const sub = ac.createOscillator();
  const lp = ac.createBiquadFilter();
  const env = ac.createGain();
  osc.type = "sawtooth";
  sub.type = "square";
  osc.frequency.value = freq;
  sub.frequency.value = freq / 2;
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(3200, t);
  lp.frequency.exponentialRampToValueAtTime(600, t + 0.5);
  env.gain.setValueAtTime(0, t);
  env.gain.linearRampToValueAtTime(0.12, t + 0.01);
  env.gain.exponentialRampToValueAtTime(0.0001, t + 0.7);
  osc.connect(lp);
  sub.connect(lp);
  lp.connect(env);
  env.connect(ac.destination);
  osc.start(t);
  sub.start(t);
  osc.stop(t + 0.75);
  sub.stop(t + 0.75);
}

/* ---------- Practicar: tono, tempo y loop (solo para el tema que se está practicando) ---------- */

type Practice = { trackId: string | null; semitones: number; tempo: number; loop: { start: number; end: number } | null };
const practice: Practice = { trackId: null, semitones: 0, tempo: 1, loop: null };
const practiceListeners = new Set<() => void>();
let loopFrame: number | null = null;
let workletLoaded: Promise<boolean> | null = null;

let snapshot: Readonly<Practice> = { ...practice };

function emitPractice() {
  snapshot = { ...practice };
  practiceListeners.forEach((l) => l());
}

export function subscribePractice(cb: () => void) {
  practiceListeners.add(cb);
  return () => void practiceListeners.delete(cb);
}

export function getPractice(): Readonly<Practice> {
  return snapshot;
}

/*
  Motor de tono y tempo.
  - Principal: Signalsmith Stretch (librería profesional, WASM). El tempo lo cambia el propio <audio>
    como un disco más rápido o más lento (sin procesar, así no ensucia nada) y Signalsmith corrige el tono:
    sube o baja lo que pediste y descuenta lo que movió el cambio de velocidad.
  - Si el navegador no puede cargarla: el tempo lo hace el navegador y el tono el pitch shifter simple.
  Cuando no se practica nada, el audio no pasa por ningún procesador: suena igual que siempre.
*/
type StretchNode = AudioNode & { schedule: (o: Record<string, number | boolean>) => void };
let engine: "stretch" | "basic" | null = null;
let routedThrough = false;

function practiceOn() {
  return !!practice.trackId && audioEl?.dataset.trackId === practice.trackId;
}

function needsProcessing() {
  return practiceOn() && (practice.semitones !== 0 || practice.tempo !== 1);
}

/** Pasa el audio por el procesador o lo deja directo. */
function route(through: boolean) {
  if (!graph?.pitch || routedThrough === through) return;
  graph.source.disconnect();
  if (through) graph.source.connect(graph.pitch);
  else graph.source.connect(graph.input);
  routedThrough = through;
}

/** preservesPitch con todos sus nombres (Safari viejo usa el de webkit). */
function setPreservesPitch(el: HTMLAudioElement, on: boolean) {
  const e = el as HTMLAudioElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
  e.preservesPitch = on;
  e.webkitPreservesPitch = on;
  e.mozPreservesPitch = on;
}

function applyAudio() {
  const el = audioEl;
  if (!el) return;
  const on = practiceOn();
  const rate = on ? practice.tempo : 1;
  const semis = on ? practice.semitones : 0;
  const active = needsProcessing();

  if (engine === "stretch" && graph?.pitch) {
    // El <audio> cambia de velocidad como un vinilo (también cambia el tono); Signalsmith lo corrige.
    // Si el navegador no deja apagar preservesPitch, el tempo ya no mueve el tono: no hay nada que descontar.
    const vinyl = "preservesPitch" in el || "webkitPreservesPitch" in el;
    setPreservesPitch(el, !(active && vinyl));
    const shift = active ? semis - (vinyl ? 12 * Math.log2(rate) : 0) : 0;
    (graph.pitch as unknown as StretchNode).schedule({ semitones: shift });
    route(active);
  } else {
    setPreservesPitch(el, true);
    if (engine === "basic" && graph?.pitch) {
      const ratio = Math.pow(2, semis / 12);
      (graph.pitch as AudioWorkletNode).parameters.get("ratio")?.setValueAtTime(ratio, graph.ctx.currentTime);
      route(semis !== 0);
    }
  }
  el.defaultPlaybackRate = rate;
  el.playbackRate = rate;
}

function loopTick() {
  loopFrame = null;
  const el = audioEl;
  const l = practice.loop;
  if (!el || !l || el.dataset.trackId !== practice.trackId) return;
  if (el.currentTime >= l.end || el.currentTime < l.start - 0.5) el.currentTime = l.start;
  loopFrame = requestAnimationFrame(loopTick);
}

function applyLoop() {
  if (loopFrame != null) cancelAnimationFrame(loopFrame);
  loopFrame = null;
  if (practice.loop) loopFrame = requestAnimationFrame(loopTick);
}

const trackLoadListeners = new Set<(trackId: string) => void>();

/** Avisa cada vez que el reproductor carga un tema (lo usan los stems para soltar el anterior). */
export function subscribeTrackLoad(cb: (trackId: string) => void) {
  trackLoadListeners.add(cb);
  return () => void trackLoadListeners.delete(cb);
}

/**
 * Cambia lo que suena (por ejemplo, la mezcla de stems) sin cortar: sigue desde el mismo segundo,
 * con el mismo tono, tempo y loop. Devuelve la fuente anterior, o null si ese tema no está sonando.
 */
export function swapPracticeSource(trackId: string, src: string) {
  const el = audioEl;
  if (!el || el.dataset.trackId !== trackId) return null;
  const previous = el.currentSrc || el.src;
  if (previous === src) return previous;
  const at = el.currentTime;
  const wasPlaying = !el.paused;
  el.src = src;
  el.addEventListener(
    "loadedmetadata",
    () => {
      el.currentTime = at;
      // Al cargar, el navegador vuelve la velocidad a la normal: se aplica de nuevo la práctica.
      applyAudio();
      if (wasPlaying) void el.play().catch(() => undefined);
    },
    { once: true },
  );
  applyAudio();
  return previous;
}

/** Lo llama el reproductor cada vez que carga un tema: si es otro, la práctica se apaga sola. */
export function practiceOnLoad(trackId: string) {
  if (audioEl) audioEl.dataset.trackId = trackId;
  trackLoadListeners.forEach((l) => l(trackId));
  if (practice.trackId && practice.trackId !== trackId) {
    Object.assign(practice, { trackId: null, semitones: 0, tempo: 1, loop: null });
    emitPractice();
  }
  applyAudio();
  applyLoop();
}

let engineReady: Promise<boolean> | null = null;

/** Arma el motor una sola vez, aunque toquen los botones varias veces seguidas. Si falla, se puede reintentar. */
function ensureEngine() {
  engineReady ??= buildEngine().then((ok) => {
    if (!ok) engineReady = null;
    return ok;
  });
  return engineReady;
}

/* Estado del motor, para la barra de carga de la pestaña Practicar. */
export type EngineStatus = { stage: "idle" | "conectando" | "cargando" | "listo" | "basico" | "error"; progress: number };
let engineStatus: EngineStatus = { stage: "idle", progress: 0 };
const engineListeners = new Set<() => void>();
function setEngineStatus(next: EngineStatus) {
  engineStatus = next;
  engineListeners.forEach((l) => l());
}
export function subscribeEngine(cb: () => void) {
  engineListeners.add(cb);
  return () => void engineListeners.delete(cb);
}
export function getEngineStatus() {
  return engineStatus;
}

/** Corta una espera que se cuelga (si el navegador no responde, no se queda cargando para siempre). */
function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("tardó demasiado")), ms))]);
}

/*
  La librería se carga tal cual viene (public/vendor), sin pasar por el empaquetador de Next:
  su procesador se arma convirtiendo su propio código en texto, y al minificarlo se rompía
  ("c is not defined") y nunca arrancaba. Es una copia exacta de signalsmith-stretch 1.3.2 (MIT).
*/
const STRETCH_URL = "/vendor/signalsmith-stretch-1.3.2.mjs";
type StretchFactory = (ctx: BaseAudioContext, options?: AudioWorkletNodeOptions) => Promise<StretchNode>;
// import en tiempo de ejecución, fuera del empaquetador
function importUnbundled(url: string): Promise<{ default: StretchFactory }> {
  return new Function("u", "return import(u)")(url) as Promise<{ default: StretchFactory }>;
}

async function buildEngine() {
  setEngineStatus({ stage: "conectando", progress: 0.15 });
  const ok = await withTimeout(enableFx(), 8000).catch(() => false);
  if (!ok || !graph) {
    setEngineStatus({ stage: "error", progress: 0 });
    return false;
  }
  if (graph.pitch) {
    setEngineStatus({ stage: engine === "basic" ? "basico" : "listo", progress: 1 });
    return true;
  }
  const g = graph;
  try {
    setEngineStatus({ stage: "cargando", progress: 0.45 });
    const { default: SignalsmithStretch } = await withTimeout(importUnbundled(STRETCH_URL), 10000);
    setEngineStatus({ stage: "cargando", progress: 0.75 });
    const node = await withTimeout(SignalsmithStretch(g.ctx, { outputChannelCount: [2] }), 10000);
    node.connect(g.input);
    node.schedule({ active: true, semitones: 0 });
    g.pitch = node as unknown as AudioWorkletNode;
    engine = "stretch";
    setEngineStatus({ stage: "listo", progress: 1 });
    return true;
  } catch {
    // Plan B: el pitch shifter simple de MUTE (suena peor, pero cambia el tono).
    try {
      workletLoaded ??= g.ctx.audioWorklet.addModule("/worklets/pitch-shifter.js").then(
        () => true,
        () => {
          workletLoaded = null;
          return false;
        },
      );
      if (!(await withTimeout(workletLoaded, 8000))) throw new Error("sin worklet");
      const node = new AudioWorkletNode(g.ctx, "mute-pitch-shifter", { outputChannelCount: [2] });
      node.connect(g.input);
      g.pitch = node;
      engine = "basic";
      setEngineStatus({ stage: "basico", progress: 1 });
      return true;
    } catch {
      setEngineStatus({ stage: "error", progress: 0 });
      return false;
    }
  }
}

/** Sube o baja el tono (en semitonos) del tema que se practica. Devuelve false si el navegador no deja. */
export async function setPracticePitch(trackId: string, semitones: number) {
  practice.trackId = trackId;
  practice.semitones = semitones;
  emitPractice();
  let ok = true;
  if (needsProcessing() || (semitones !== 0 && !practiceOn())) ok = await ensureEngine();
  applyAudio();
  return ok || semitones === 0;
}

/** Tempo del tema que se practica: 1 = original, 0.8 = 20 % más lento. Nunca cambia el tono. */
export function setPracticeTempo(trackId: string, tempo: number) {
  practice.trackId = trackId;
  practice.tempo = tempo;
  emitPractice();
  applyAudio(); // mientras arranca el motor, el navegador ya cambia la velocidad sin tocar el tono
  if (needsProcessing()) void ensureEngine().then(() => applyAudio());
}

/** Repite un tramo (en segundos del tema). null lo apaga. */
export function setPracticeLoop(trackId: string, loop: { start: number; end: number } | null) {
  practice.trackId = trackId;
  practice.loop = loop;
  emitPractice();
  applyLoop();
}

/** Todo como el original. */
export function resetPractice() {
  Object.assign(practice, { semitones: 0, tempo: 1, loop: null });
  emitPractice();
  applyAudio();
  applyLoop();
}
