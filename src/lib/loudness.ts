/*
  Volumen parejo entre temas.
  - Al subir: se mide el volumen percibido del mp3 en el navegador (LUFS integrado, BS.1770 con filtro K y compuertas).
  - Al reproducir: si un tema suena más fuerte que la referencia, se le baja el volumen. Nunca se sube
    (subir haría clipear) y los archivos no se tocan.
*/

/** Referencia: lo que usan Spotify y YouTube. Un tema a −8 LUFS se baja 6 dB; uno a −16 queda igual. */
export const TARGET_LUFS = -14;
/** Como mucho se baja 12 dB (a un cuarto), por si una medición sale rara. */
const MIN_GAIN = 0.25;

/** Cuánto multiplicar el volumen del reproductor para un tema medido (1 = igual). */
export function gainFor(lufs: number | null | undefined) {
  if (lufs == null || !Number.isFinite(lufs)) return 1;
  const db = Math.min(0, TARGET_LUFS - lufs);
  return Math.max(MIN_GAIN, 10 ** (db / 20));
}

type OfflineCtor = typeof OfflineAudioContext;
function offlineCtor(): OfflineCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  return w.OfflineAudioContext ?? w.webkitOfflineAudioContext ?? null;
}

/**
 * Mide el volumen percibido de un archivo de audio. Devuelve LUFS (ej. −9.4) o null si no se pudo
 * (navegador viejo, archivo raro, poca memoria). Nunca tira error: si falla, el tema suena como siempre.
 */
export async function measureLoudness(file: Blob): Promise<number | null> {
  const Offline = offlineCtor();
  if (!Offline) return null;
  try {
    const raw = await file.arrayBuffer();
    const decoded = await new Offline(1, 1, 44100).decodeAudioData(raw);
    const channels = Math.min(2, decoded.numberOfChannels);
    const rate = decoded.sampleRate;

    // Filtro K (BS.1770): un realce de agudos y un corte de graves, aplicados con el motor de audio del navegador.
    const ctx = new Offline(channels, decoded.length, rate);
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    const shelf = ctx.createBiquadFilter();
    shelf.type = "highshelf";
    shelf.frequency.value = 1681;
    shelf.gain.value = 4;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 38;
    hp.Q.value = 0.5;
    src.connect(shelf).connect(hp).connect(ctx.destination);
    src.start();
    const out = await ctx.startRendering();

    // Bloques de 400 ms que se pisan un 75 %.
    const block = Math.round(rate * 0.4);
    const hop = Math.round(rate * 0.1);
    const data = Array.from({ length: channels }, (_, c) => out.getChannelData(c));
    const blocks: number[] = [];
    for (let start = 0; start + block <= out.length; start += hop) {
      let sum = 0;
      for (const ch of data) {
        let s = 0;
        for (let i = start; i < start + block; i++) s += ch[i] * ch[i];
        sum += s / block;
      }
      blocks.push(sum);
    }
    if (!blocks.length) return null;

    const lufs = (ms: number) => -0.691 + 10 * Math.log10(ms);
    const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
    // Compuerta absoluta (−70) y relativa (−10 respecto del promedio): no cuentan los silencios.
    const abs = blocks.filter((b) => b > 0 && lufs(b) > -70);
    if (!abs.length) return null;
    const relGate = lufs(mean(abs)) - 10;
    const gated = abs.filter((b) => lufs(b) > relGate);
    const result = lufs(mean(gated.length ? gated : abs));
    return Number.isFinite(result) ? Math.round(result * 100) / 100 : null;
  } catch {
    return null;
  }
}
