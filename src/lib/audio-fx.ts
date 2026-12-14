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
    const ok = await reloadWithCors(el);
    if (!ok) return false;
    const source = ac.createMediaElementSource(el);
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

    source.connect(filter);
    filter.connect(dry);
    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    dry.connect(master);
    wet.connect(master);
    master.connect(analyser);
    analyser.connect(ac.destination);

    graph = { ctx: ac, filter, dry, wet, delay, feedback, master, analyser };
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
