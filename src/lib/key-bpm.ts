/*
  Autodetectar BPM y tonalidad, todo en el navegador (sin servidor, sin costo, el mp3 no sale del celu).
  - BPM: "flujo espectral" (cuánto aparece de golpe en cada instante: bombo, caja, hats) → autocorrelación
    para ver cada cuánto se repite → el pulso más fuerte entre 60 y 200, con preferencia suave por 80–160.
  - Tonalidad: cromagrama (cuánta energía tiene cada una de las 12 notas en todo el tema) comparado con los
    perfiles de las 24 tonalidades (mayores y menores). Gana la que mejor encaja.
  Este archivo es matemática pura (anda también en Node, para probarlo); la parte del navegador está abajo.
*/

/** Frecuencia a la que se analiza: alcanza para bombo, caja, hats y notas hasta ~5 kHz. */
export const ANALYSIS_RATE = 11025;

const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

/* ---------- FFT (radix-2, en el lugar) ---------- */

function makeFft(n: number) {
  const levels = Math.log2(n);
  const rev = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    let r = 0;
    for (let b = 0; b < levels; b++) r |= ((i >> b) & 1) << (levels - 1 - b);
    rev[i] = r;
  }
  const cos = new Float64Array(n / 2);
  const sin = new Float64Array(n / 2);
  for (let i = 0; i < n / 2; i++) {
    cos[i] = Math.cos((2 * Math.PI * i) / n);
    sin[i] = Math.sin((2 * Math.PI * i) / n);
  }
  const re = new Float64Array(n);
  const im = new Float64Array(n);
  /** Magnitudes (n/2 + 1) de un cuadro real. */
  return (input: Float64Array, out: Float64Array) => {
    for (let i = 0; i < n; i++) {
      re[rev[i]] = input[i];
      im[rev[i]] = 0;
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2;
      const step = n / size;
      for (let start = 0; start < n; start += size) {
        for (let j = 0; j < half; j++) {
          const k = j * step;
          const a = start + j;
          const b = a + half;
          const tr = re[b] * cos[k] + im[b] * sin[k];
          const ti = im[b] * cos[k] - re[b] * sin[k];
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
    for (let i = 0; i <= n / 2; i++) out[i] = Math.hypot(re[i], im[i]);
  };
}

function hann(n: number) {
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
  return w;
}

/** Cede el hilo cada tanto para que la pantalla no se trabe en celus lentos. */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/* ---------- BPM ---------- */

const BPM_FRAME = 1024;
const BPM_HOP = 128;

async function onsetEnvelope(x: Float32Array, rate: number) {
  const fft = makeFft(BPM_FRAME);
  const win = hann(BPM_FRAME);
  const frames = Math.max(0, Math.floor((x.length - BPM_FRAME) / BPM_HOP) + 1);
  const bins = BPM_FRAME / 2 + 1;
  // Solo hasta ~5 kHz (arriba casi todo es ruido de hats que confunde con el doble de tempo).
  const maxBin = Math.min(bins, Math.round((5000 / rate) * BPM_FRAME));
  const buf = new Float64Array(BPM_FRAME);
  const mag = new Float64Array(bins);
  let prev = new Float64Array(bins);
  let cur = new Float64Array(bins);
  // Tres bandas (bombo/808, caja/voces, hats) que después pesan lo mismo: si no, los hats (que ocupan
  // muchas frecuencias) tapan al bombo y la caja, y el tempo se confunde con la grilla de semicorcheas.
  const edges = [30, 180, 1200, 5000].map((hz) => Math.min(maxBin, Math.max(1, Math.round((hz / rate) * BPM_FRAME))));
  const bands = [0, 1, 2].map(() => new Float64Array(frames));
  for (let f = 0; f < frames; f++) {
    const off = f * BPM_HOP;
    for (let i = 0; i < BPM_FRAME; i++) buf[i] = x[off + i] * win[i];
    fft(buf, mag);
    for (let k = 1; k < maxBin; k++) cur[k] = Math.log1p(1000 * mag[k]);
    if (f > 0) {
      for (let b = 0; b < 3; b++) {
        let flux = 0;
        for (let k = edges[b]; k < edges[b + 1]; k++) {
          const d = cur[k] - prev[k];
          if (d > 0) flux += d;
        }
        bands[b][f] = flux;
      }
    }
    [prev, cur] = [cur, prev];
    if (f % 2000 === 1999) await breathe();
  }
  const env = new Float64Array(frames);
  for (const band of bands) {
    let mean = 0;
    for (const v of band) mean += v;
    mean /= frames || 1;
    let sd = 0;
    for (const v of band) sd += (v - mean) ** 2;
    sd = Math.sqrt(sd / (frames || 1));
    if (sd > 0) for (let i = 0; i < frames; i++) env[i] += band[i] / sd;
  }
  // Se le saca la tendencia lenta (promedio móvil de ~1 s) y se deja solo lo que sube.
  const fps = rate / BPM_HOP;
  const w = Math.round(fps * 0.5);
  const out = new Float64Array(frames);
  let sum = 0;
  for (let i = 0; i < Math.min(frames, w); i++) sum += env[i];
  for (let i = 0; i < frames; i++) {
    if (i + w < frames) sum += env[i + w];
    if (i - w - 1 >= 0) sum -= env[i - w - 1];
    const n = Math.min(frames - 1, i + w) - Math.max(0, i - w) + 1;
    out[i] = Math.max(0, env[i] - sum / n);
  }
  return { env: out, fps };
}

function autocorr(env: Float64Array, maxLag: number) {
  const n = env.length;
  const ac = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += env[i] * env[i + lag];
    ac[lag] = s / (n - lag);
  }
  return ac;
}

/** Valor de la autocorrelación en un retardo no entero (interpolación lineal). */
function acAt(ac: Float64Array, lag: number) {
  const i = Math.floor(lag);
  if (i + 1 >= ac.length) return 0;
  const t = lag - i;
  return ac[i] * (1 - t) + ac[i + 1] * t;
}

/**
 * Detecta el BPM. Devuelve un entero (ej. 140) o null si no hay pulso claro (un ambient, un a cappella).
 */
export async function detectBpm(x: Float32Array, rate: number): Promise<number | null> {
  const { env, fps } = await onsetEnvelope(x, rate);
  if (env.length < fps * 6) return null;
  const minBpm = 60;
  const maxBpm = 200;
  const maxLag = Math.ceil((fps * 60) / minBpm) * 8 + 2;
  if (maxLag >= env.length) return null;
  const ac = autocorr(env, maxLag);
  if (ac[0] <= 0) return null;

  // Para cada tempo candidato (de a 0,1 BPM): la autocorrelación a 1, 2, 4 y 8 pulsos (un "peine" binario,
  // como se arma un compás). Así gana el tempo que encaja con el compás entero y no uno "cojo" que solo
  // coincide con la grilla de hats (ej. 4/5 del tempo real).
  const comb = (b: number) => {
    const lag = (fps * 60) / b;
    return acAt(ac, lag) + acAt(ac, lag * 2) + 0.8 * acAt(ac, lag * 4) + 0.6 * acAt(ac, lag * 8);
  };
  // Preferencia suave por 80–160 (donde está casi todo el rap, trap, reggaetón, drill y RKT).
  const prior = (b: number) => Math.exp(-0.5 * (Math.log2(b / 120) / 0.8) ** 2);
  let best = 0;
  let bestScore = -Infinity;
  let total = 0;
  let count = 0;
  for (let b = minBpm; b <= maxBpm; b += 0.1) {
    const s = comb(b);
    total += s;
    count++;
    if (s > bestScore) {
      bestScore = s;
      best = b;
    }
  }
  // Sin pulso claro: el mejor no se destaca del promedio.
  if (!(bestScore > (total / count) * 1.15)) return null;

  // Doble o mitad: entre el tempo, su mitad y su doble gana el que mejor combina fuerza y rango típico.
  let bpm = best;
  let pick = -Infinity;
  for (const b of [best / 2, best, best * 2]) {
    if (b < minBpm || b > maxBpm) continue;
    const s = comb(b) * prior(b);
    if (s > pick) {
      pick = s;
      bpm = b;
    }
  }
  return Math.round(bpm);
}

/* ---------- Tonalidad ---------- */

// Perfiles de tonalidad: cuánto pesa cada grado en un tema en esa tonalidad. Base Temperley, con el menor
// ajustado a menor natural (7.ª menor fuerte, sensible débil), que es como suena casi todo el trap, drill y RKT.
const MAJOR = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
const MINOR = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 3.5, 1.5];
/** Cuánto suma que la nota más fuerte del bajo (808) sea la tónica: desempata relativo mayor/menor. */
const BASS_WEIGHT = 0.25;

function pearson(a: number[], b: number[]) {
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    num += (a[i] - ma) * (b[i] - mb);
    da += (a[i] - ma) ** 2;
    db += (b[i] - mb) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : 0;
}

const KEY_FRAME = 8192;
const KEY_HOP = 4096;

/**
 * Energía de cada una de las 12 notas (C, C#, … B) en todo el audio, y aparte solo en los graves.
 * Primero junta los picos del espectro (frecuencia exacta, interpolada), después calcula la afinación del
 * tema (muchos beats no están en La 440 justo: un sample bajado de tono, un 808 corrido) y recién ahí
 * asigna cada pico a su nota. Sin ese paso, un tema corrido 40 cents caía medio tono arriba.
 */
export async function chroma(x: Float32Array, rate: number) {
  const fft = makeFft(KEY_FRAME);
  const win = hann(KEY_FRAME);
  const bins = KEY_FRAME / 2 + 1;
  const buf = new Float64Array(KEY_FRAME);
  const mag = new Float64Array(bins);
  const acc = new Float64Array(bins + 1);
  // De ~50 Hz a ~2 kHz: graves del 808 y armonía; arriba son armónicos y ruido.
  const lo = Math.ceil((50 / rate) * KEY_FRAME);
  const hi = Math.min(bins - 1, Math.floor((2000 / rate) * KEY_FRAME));
  const frames = Math.max(0, Math.floor((x.length - KEY_FRAME) / KEY_HOP) + 1);

  // 1) Picos de cada cuadro: [frecuencia en semitonos MIDI, fuerza].
  const peaks: Float64Array[] = [];
  for (let f = 0; f < frames; f++) {
    const off = f * KEY_HOP;
    for (let i = 0; i < KEY_FRAME; i++) buf[i] = x[off + i] * win[i];
    fft(buf, mag);
    for (let k = 0; k < bins; k++) acc[k + 1] = acc[k] + mag[k];
    const list: number[] = [];
    for (let k = lo + 1; k < hi; k++) {
      if (mag[k] <= mag[k - 1] || mag[k] < mag[k + 1]) continue;
      // Solo si se destaca bien del piso de ruido local (±12 bins): un bombo o un hat no pintan notas.
      const a = Math.max(0, k - 12);
      const z = Math.min(bins, k + 13);
      if (mag[k] < 2.5 * ((acc[z] - acc[a]) / (z - a))) continue;
      // Posición exacta del pico (parábola sobre el logaritmo de los tres bins).
      const l = Math.log(mag[k - 1] + 1e-12);
      const c = Math.log(mag[k] + 1e-12);
      const r = Math.log(mag[k + 1] + 1e-12);
      const den = l - 2 * c + r;
      const d = den < 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (l - r)) / den)) : 0;
      const hz = ((k + d) * rate) / KEY_FRAME;
      list.push(69 + 12 * Math.log2(hz / 440), Math.sqrt(mag[k]));
    }
    peaks.push(Float64Array.from(list));
    if (f % 100 === 99) await breathe();
  }

  // 2) Afinación: promedio circular de cuánto se corren los picos de la nota más cercana (±50 cents).
  let sx = 0;
  let sy = 0;
  for (const list of peaks)
    for (let i = 0; i < list.length; i += 2) {
      const ang = 2 * Math.PI * (list[i] - Math.round(list[i]));
      sx += list[i + 1] * Math.cos(ang);
      sy += list[i + 1] * Math.sin(ang);
    }
  const tuning = sx || sy ? Math.atan2(sy, sx) / (2 * Math.PI) : 0;

  // 3) Cromagrama con esa afinación.
  const bassMidi = 69 + 12 * Math.log2(200 / 440);
  const total = new Array<number>(12).fill(0);
  const bass = new Array<number>(12).fill(0);
  for (const list of peaks) {
    const c = new Array<number>(12).fill(0);
    const b = new Array<number>(12).fill(0);
    for (let i = 0; i < list.length; i += 2) {
      const midi = list[i] - tuning;
      const near = Math.round(midi);
      const dist = Math.abs(midi - near);
      if (dist > 0.4) continue;
      const v = list[i + 1] * Math.cos((dist / 0.4) * (Math.PI / 2)) ** 2;
      const pc = ((near % 12) + 12) % 12;
      c[pc] += v;
      if (list[i] <= bassMidi) b[pc] += v;
    }
    const max = Math.max(...c);
    if (max > 0) for (let i = 0; i < 12; i++) total[i] += c[i] / max;
    const bmax = Math.max(...b);
    if (bmax > 0) for (let i = 0; i < 12; i++) bass[i] += b[i] / bmax;
  }
  return { total, bass, tuning };
}

/**
 * Detecta la tonalidad con el mismo formato que usa la web ("C", "F#m", "A#m"…). Null si no hay notas
 * claras (un loop de drums solo).
 */
export async function detectKey(x: Float32Array, rate: number): Promise<string | null> {
  const { total: c, bass } = await chroma(x, rate);
  if (c.reduce((a, b) => a + b, 0) <= 0) return null;
  const bmax = Math.max(...bass);
  let best = { key: "", r: -Infinity, fit: 0 };
  for (let tonic = 0; tonic < 12; tonic++) {
    const rot = (p: number[]) => p.map((_, i) => p[(i - tonic + 12) % 12]);
    const bonus = bmax > 0 ? BASS_WEIGHT * (bass[tonic] / bmax) : 0;
    const rMaj = pearson(c, rot(MAJOR));
    const rMin = pearson(c, rot(MINOR));
    if (rMaj + bonus > best.r) best = { key: NOTES[tonic], r: rMaj + bonus, fit: rMaj };
    if (rMin + bonus > best.r) best = { key: `${NOTES[tonic]}m`, r: rMin + bonus, fit: rMin };
  }
  // Si nada encaja de verdad, mejor no inventar.
  return best.fit > 0.45 ? best.key : null;
}

/* ---------- Navegador ---------- */

type OfflineCtor = typeof OfflineAudioContext;
function offlineCtor(): OfflineCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  return w.OfflineAudioContext ?? w.webkitOfflineAudioContext ?? null;
}

/** Hasta cuánto audio se analiza (del medio del tema, para saltear intros sin drums). */
const MAX_SECONDS = 120;

/**
 * Escucha el archivo (o una URL del bucket público) y devuelve BPM y tonalidad. Nunca tira error:
 * lo que no se pudo detectar vuelve como null.
 */
export async function detectKeyAndBpm(source: Blob | string): Promise<{ bpm: number | null; key: string | null }> {
  const Offline = offlineCtor();
  if (!Offline) return { bpm: null, key: null };
  try {
    const raw = typeof source === "string" ? await (await fetch(source)).arrayBuffer() : await source.arrayBuffer();
    const decoded = await new Offline(1, 1, 44100).decodeAudioData(raw);
    // Se pasa a mono y a 11 kHz con el motor de audio del navegador (rápido y con buen filtro).
    const startSec = decoded.duration > MAX_SECONDS ? (decoded.duration - MAX_SECONDS) * 0.4 : 0;
    const seconds = Math.min(decoded.duration, MAX_SECONDS);
    const ctx = new Offline(1, Math.max(1, Math.ceil(seconds * ANALYSIS_RATE)), ANALYSIS_RATE);
    const src = ctx.createBufferSource();
    src.buffer = decoded;
    src.connect(ctx.destination);
    src.start(0, startSec, seconds);
    const mono = (await ctx.startRendering()).getChannelData(0);
    const bpm = await detectBpm(mono, ANALYSIS_RATE).catch(() => null);
    const key = await detectKey(mono, ANALYSIS_RATE).catch(() => null);
    return { bpm: bpm && bpm >= 40 && bpm <= 250 ? bpm : null, key };
  } catch {
    return { bpm: null, key: null };
  }
}
