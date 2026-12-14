"use client";

import { subscribeTrackLoad, swapPracticeSource } from "@/lib/audio-fx";

/*
  Separar stems (voz, batería, bajo y resto) en el dispositivo de cada persona.
  El trabajo pesado lo hace /public/workers/stems-worker.mjs. Acá se decodifica el tema, se habla con el
  worker y se arma la mezcla: con los stems separados, el reproductor pasa a sonar la mezcla que elegís
  (con el mismo tono, tempo y loop de "Editar tema"). Al cambiar de tema todo vuelve al original.
*/

export type StemName = "vocals" | "drums" | "bass" | "other" | "instrumental";
/** Compu: 4 stems con HTDemucs (la mejor calidad). */
export const STEMS_FULL: { name: StemName; label: string }[] = [
  { name: "vocals", label: "Voz" },
  { name: "drums", label: "Batería" },
  { name: "bass", label: "Bajo" },
  { name: "other", label: "Resto" },
];
/** Celu: voz e instrumental con un modelo liviano (el de 4 stems no entra en la memoria de un iPhone). */
export const STEMS_LITE: { name: StemName; label: string }[] = [
  { name: "vocals", label: "Voz" },
  { name: "instrumental", label: "Instrumental" },
];

export type StemStage = "idle" | "decodificando" | "motor" | "descargando" | "preparando" | "separando" | "mezclando" | "listo" | "error";
export type StemsState = {
  trackId: string | null;
  stage: StemStage;
  progress: number;
  error: string | null;
  gains: Partial<Record<StemName, number>>;
  /** Versión liviana (celu): solo voz e instrumental. */
  lite: boolean;
  /** El reproductor está sonando la mezcla de stems (y no el archivo original). */
  usingMix: boolean;
  /** Segundos que tardó la separación y si usó la placa de video. */
  took: { seconds: number; gpu: boolean } | null;
};

/** Hasta 8 minutos: más largo no entra cómodo en la memoria de un celu. */
export const MAX_SECONDS = 8 * 60;
const FULL: Partial<Record<StemName, number>> = { vocals: 1, drums: 1, bass: 1, other: 1, instrumental: 1 };

let state: StemsState = { trackId: null, stage: "idle", progress: 0, error: null, gains: FULL, lite: false, usingMix: false, took: null };
const listeners = new Set<() => void>();
function set(next: Partial<StemsState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}
export function subscribeStems(cb: () => void) {
  listeners.add(cb);
  return () => void listeners.delete(cb);
}
export function getStems(): StemsState {
  return state;
}

/*
  Si el navegador se queda sin memoria, Safari cierra la página sin avisar. Antes de cada paso se anota
  en qué etapa va; si al volver la nota sigue ahí, la separación anterior no terminó (se cerró).
*/
const CRASH_KEY = "mute:stems-intento";
function note(stage: string | null) {
  try {
    if (stage) localStorage.setItem(CRASH_KEY, JSON.stringify({ stage, lite: state.lite, at: Date.now() }));
    else localStorage.removeItem(CRASH_KEY);
  } catch {
    /* sin localStorage: no pasa nada */
  }
}
/** Si la versión liviana ya cerró la página una vez, la próxima va sin placa de video (modo seguro). */
function crashedLite() {
  try {
    const raw = localStorage.getItem(CRASH_KEY);
    return raw ? !!(JSON.parse(raw) as { lite?: boolean }).lite : false;
  } catch {
    return false;
  }
}
let safeMode = false;

/** Etapa en la que se cerró la página la última vez (o null si terminó bien). */
export function lastCrash(): string | null {
  if (busy) return null;
  try {
    const raw = localStorage.getItem(CRASH_KEY);
    return raw ? ((JSON.parse(raw) as { stage?: string }).stage ?? "separando") : null;
  } catch {
    return null;
  }
}
export function forgetCrash() {
  safeMode = safeMode || crashedLite();
  note(null);
}

let worker: Worker | null = null;
let busy = false;

/* Diagnóstico temporal: cada paso queda en los logs del servidor (para ver dónde se cierra Safari). */
let runId = "";
let runStart = 0;
export function diag(step: string, extra: Record<string, unknown> = {}) {
  try {
    const body = JSON.stringify({ run: runId, ms: Math.round(performance.now() - runStart), step, ...extra });
    if (!navigator.sendBeacon?.("/api/diag", body)) void fetch("/api/diag", { method: "POST", body, keepalive: true });
  } catch {
    /* sin diagnóstico: no pasa nada */
  }
}
let mixUrl: string | null = null;
let originalSrc: string | null = null;
let mixId = 0;

type WorkerMsg =
  | { type: "stage"; stage: "motor" | "descargando" | "preparando" | "separando"; progress: number }
  | { type: "done"; seconds: number; gpu: boolean }
  | { type: "mixed"; id: number; wav: ArrayBuffer }
  | { type: "stem"; name: StemName; wav: ArrayBuffer }
  | { type: "error"; message: string };

const waiting = new Map<string, (m: WorkerMsg) => void>();

function getWorker() {
  if (worker) return worker;
  // Ruta armada en tiempo de ejecución: el worker no pasa por el armado de Next.
  const url = ["", "workers", "stems-worker.mjs"].join("/");
  worker = new Worker(url, { type: "module" });
  worker.onmessage = (e: MessageEvent<WorkerMsg>) => {
    const m = e.data;
    if (m.type === "stage") {
      if (m.stage !== state.stage) note(m.stage);
      if (state.stage !== "error") set({ stage: m.stage, progress: m.progress });
      return;
    }
    const key = m.type === "mixed" ? `mixed:${m.id}` : m.type === "stem" ? `stem:${m.name}` : "job";
    const resolve = waiting.get(key) ?? waiting.get("job");
    if (m.type === "error") {
      // Un error le llega a quien esté esperando (o a todos).
      waiting.forEach((r) => r(m));
      waiting.clear();
      return;
    }
    if (resolve) {
      waiting.delete(waiting.has(key) ? key : "job");
      resolve(m);
    }
  };
  worker.onerror = () => {
    waiting.forEach((r) => r({ type: "error", message: "El separador se cerró de golpe (puede que falte memoria)." }));
    waiting.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

function ask(key: string, msg: unknown, transfer: Transferable[] = []) {
  return new Promise<WorkerMsg>((resolve) => {
    waiting.set(key, resolve);
    getWorker().postMessage(msg, transfer);
  });
}

export function isMobile() {
  if (typeof navigator === "undefined") return false;
  return /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));
}

/** Baja el mp3 y lo pasa a audio estéreo de 44,1 kHz (lo que espera el modelo). */
async function decode(audioUrl: string) {
  const res = await fetch(audioUrl);
  if (!res.ok) throw new Error("No se pudo bajar el tema.");
  const data = await res.arrayBuffer();
  diag("mp3-bajado", { bytes: data.byteLength });
  const Offline =
    window.OfflineAudioContext ?? (window as unknown as { webkitOfflineAudioContext: typeof OfflineAudioContext }).webkitOfflineAudioContext;
  const ctx = new Offline(2, 44100, 44100);
  const buffer = await ctx.decodeAudioData(data);
  if (buffer.duration > MAX_SECONDS) throw new Error("El tema dura más de 8 minutos: es demasiado largo para separarlo acá.");
  diag("decodificado", { seconds: Math.round(buffer.duration), rate: buffer.sampleRate, ch: buffer.numberOfChannels });
  const left = buffer.getChannelData(0).slice();
  const right = buffer.numberOfChannels > 1 ? buffer.getChannelData(1).slice() : left.slice();
  return { left, right };
}

/** Separa el tema en voz, batería, bajo y resto. Devuelve true si salió bien. */
export async function separateStems(trackId: string, audioUrl: string) {
  if (busy) return false;
  busy = true;
  restoreOriginal();
  const lite = isMobile();
  if (lite && crashedLite()) safeMode = true;
  runId = Math.random().toString(36).slice(2, 8);
  runStart = performance.now();
  diag("inicio", {
    lite,
    safe: safeMode,
    ua: navigator.userAgent.slice(0, 160),
    cores: navigator.hardwareConcurrency,
    gpu: "gpu" in navigator,
    coi: self.crossOriginIsolated,
  });
  set({ trackId, stage: "decodificando", progress: 0, error: null, gains: FULL, lite, usingMix: false, took: null });
  note("decodificando");
  try {
    const { left, right } = await decode(audioUrl);
    if (state.trackId !== trackId) return false;
    diag("enviado-al-worker", { samples: left.length });
    const done = await ask("job", { type: "separate", left, right, mobile: lite, lite, safe: safeMode, runId, runStart: Date.now() - Math.round(performance.now() - runStart) }, [left.buffer, right.buffer]);
    if (done.type === "error") {
      diag("error", { message: done.message });
      throw new Error(done.message);
    }
    diag("listo", { seconds: done.type === "done" ? Math.round(done.seconds) : null });
    if (done.type !== "done") throw new Error("Respuesta inesperada del separador.");
    if (state.trackId !== trackId) {
      worker?.postMessage({ type: "clear" }); // cambiaron de tema mientras tanto: se libera la memoria
      return false;
    }
    set({ stage: "listo", progress: 1, took: { seconds: done.seconds, gpu: done.gpu } });
    return true;
  } catch (e) {
    if (state.trackId === trackId) set({ stage: "error", error: e instanceof Error ? e.message : "No se pudo separar el tema." });
    return false;
  } finally {
    busy = false;
    note(null);
  }
}

let mixTimer: ReturnType<typeof setTimeout> | null = null;

/** Cambia el volumen de un stem (0 = apagado, 1 = normal, hasta 2). La mezcla se arma al soltar. */
export function setStemGain(name: StemName, gain: number) {
  set({ gains: { ...state.gains, [name]: gain } });
  if (mixTimer) clearTimeout(mixTimer);
  mixTimer = setTimeout(() => void applyMix(), 250);
}

export function setAllGains(gains: Partial<Record<StemName, number>>) {
  set({ gains });
  if (mixTimer) clearTimeout(mixTimer);
  void applyMix();
}

function isOriginal(g: Partial<Record<StemName, number>>) {
  return Object.values(g).every((v) => v === 1);
}

async function applyMix() {
  if (state.stage !== "listo" && state.stage !== "mezclando") return;
  const gains = state.gains;
  // Todo al 100 %: suena el archivo original (mejor calidad que el remix de los stems).
  if (isOriginal(gains)) return restoreOriginal();
  const id = ++mixId;
  set({ stage: "mezclando" });
  const m = await ask(`mixed:${id}`, { type: "mix", id, gains });
  if (id !== mixId) return; // ya pidieron otra mezcla
  if (m.type !== "mixed") {
    set({ stage: "error", error: m.type === "error" ? m.message : "No se pudo armar la mezcla." });
    return;
  }
  const url = URL.createObjectURL(new Blob([m.wav], { type: "audio/wav" }));
  const prev = mixUrl;
  mixUrl = url;
  const replaced = swapPracticeSource(state.trackId!, url);
  if (replaced != null && originalSrc == null) originalSrc = replaced;
  if (prev) URL.revokeObjectURL(prev);
  set({ stage: "listo", usingMix: replaced != null });
}

/** Vuelve a sonar el archivo original (los stems quedan separados para seguir usándolos). */
export function restoreOriginal() {
  if (originalSrc && state.trackId) swapPracticeSource(state.trackId, originalSrc);
  originalSrc = null;
  if (mixUrl) URL.revokeObjectURL(mixUrl);
  mixUrl = null;
  if (state.stage === "mezclando") set({ stage: "listo" });
  set({ usingMix: false });
}

/** Archivo WAV de un stem, para descargarlo. */
export async function stemFile(name: StemName): Promise<Blob> {
  const m = await ask(`stem:${name}`, { type: "stem", name });
  if (m.type !== "stem") throw new Error(m.type === "error" ? m.message : "No se pudo preparar el archivo.");
  return new Blob([m.wav], { type: "audio/wav" });
}

/** Si el reproductor carga otro tema, los stems de este se descartan (y se libera la memoria). */
if (typeof window !== "undefined") {
  subscribeTrackLoad((trackId) => {
    if (!state.trackId || state.trackId === trackId) return;
    originalSrc = null; // el reproductor ya puso el tema nuevo
    if (mixUrl) URL.revokeObjectURL(mixUrl);
    mixUrl = null;
    worker?.postMessage({ type: "clear" });
    set({ trackId: null, stage: "idle", progress: 0, error: null, gains: FULL, lite: false, usingMix: false, took: null });
  });
}
