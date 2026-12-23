/** Onda real de un audio, calculada en el navegador: para elegir el fragmento de una historia y para dibujarla. */

type OfflineCtor = typeof OfflineAudioContext;
function offlineCtor(): OfflineCtor {
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  const ctor = w.OfflineAudioContext ?? w.webkitOfflineAudioContext;
  if (!ctor) throw new Error("audio_ilegible");
  return ctor;
}

/** Cuántas mediciones por segundo se guardan de cada audio. */
const PER_SECOND = 20;

export type Wave = { seconds: number; levels: Float32Array };

/** Decodifica el audio a baja resolución (poca memoria en el celu) y mide el nivel cada 50 ms. */
export async function readWave(raw: ArrayBuffer): Promise<Wave> {
  const Offline = offlineCtor();
  let decoded: AudioBuffer;
  try {
    decoded = await new Offline(1, 1, 11025).decodeAudioData(raw.slice(0));
  } catch {
    try {
      decoded = await new Offline(1, 1, 44100).decodeAudioData(raw.slice(0));
    } catch {
      throw new Error("audio_ilegible");
    }
  }
  const data = decoded.getChannelData(0);
  const step = decoded.sampleRate / PER_SECOND;
  const levels = new Float32Array(Math.max(1, Math.floor(data.length / step)));
  for (let i = 0; i < levels.length; i++) {
    let sum = 0;
    const a = Math.floor(i * step);
    const z = Math.floor((i + 1) * step);
    for (let j = a; j < z; j++) sum += data[j] * data[j];
    levels[i] = Math.sqrt(sum / (z - a));
  }
  return { seconds: decoded.duration, levels };
}

/** `count` barras de 0 a 100 del tramo [from, to] en segundos. */
export function barsBetween(wave: Wave, from: number, to: number, count: number) {
  const a = from * PER_SECOND;
  const span = Math.max(0, (to - from) * PER_SECOND);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const s = Math.floor(a + (span * i) / count);
    const e = Math.max(s + 1, Math.floor(a + (span * (i + 1)) / count));
    let top = 0;
    for (let j = s; j < e && j < wave.levels.length; j++) top = Math.max(top, wave.levels[j]);
    out.push(top);
  }
  const max = Math.max(...out, 0.0001);
  return out.map((v) => Math.round((v / max) * 100));
}

/** Dónde arranca el tramo con más fuerza (suele ser el estribillo o el drop): el recorte que se propone. */
export function loudestStart(wave: Wave, duration: number) {
  const n = Math.round(duration * PER_SECOND);
  if (wave.levels.length <= n) return 0;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += wave.levels[i];
  let best = sum;
  let at = 0;
  for (let i = n; i < wave.levels.length; i++) {
    sum += wave.levels[i] - wave.levels[i - n];
    if (sum > best * 1.001) {
      best = sum;
      at = i - n + 1;
    }
  }
  return at / PER_SECOND;
}
