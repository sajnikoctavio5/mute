/*
  Separación liviana para celulares: voz e instrumental con UVR MDX-Net "Inst HQ 3" (Ultimate Vocal
  Remover, licencia MIT). Pesa ~67 MB y usa mucha menos memoria que HTDemucs (que en el iPhone cerraba
  Safari). El modelo devuelve el instrumental; la voz es el tema menos el instrumental.

  Parámetros del modelo (los de UVR para Inst HQ 3): n_fft 6144, hop 1024, 3072 bins, 256 frames,
  ventana Hann periódica, STFT sin normalizar y centrado con reflejo. Cada pedazo es de
  1024 × 255 = 261120 muestras y se descartan 3072 de cada borde (TRIM) para que no haya cortes.
*/

const NFFT = 6144;
const HOP = 1024;
const DIMF = 3072;
const DIMT = 256;
const BINS = NFFT / 2 + 1; // 3073
const CHUNK = HOP * (DIMT - 1); // 261120
const TRIM = NFFT / 2; // 3072
const GEN = CHUNK - 2 * TRIM; // 254976
/** Corrección de volumen del instrumental que usa UVR para este modelo. */
export const COMPENSATE = 1.022;

/* ---------- FFT de 6144 = 3 × 2048 (radix-2 para 2048 y un paso de 3) ---------- */

const M = 2048;
const rev = new Uint32Array(M);
for (let i = 0, bits = 11; i < M; i++) {
  let r = 0;
  for (let b = 0, n = i; b < bits; b++, n >>= 1) r = (r << 1) | (n & 1);
  rev[i] = r;
}
const twR = new Float64Array(M / 2);
const twI = new Float64Array(M / 2);
for (let k = 0; k < M / 2; k++) {
  twR[k] = Math.cos((-2 * Math.PI * k) / M);
  twI[k] = Math.sin((-2 * Math.PI * k) / M);
}
function fft2048(re, im) {
  for (let i = 0; i < M; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  for (let size = 2; size <= M; size <<= 1) {
    const half = size >> 1;
    const step = M / size;
    for (let i = 0; i < M; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half;
        const tr = re[b] * twR[k] - im[b] * twI[k];
        const ti = re[b] * twI[k] + im[b] * twR[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}
const bigR = new Float64Array(NFFT);
const bigI = new Float64Array(NFFT);
for (let k = 0; k < NFFT; k++) {
  bigR[k] = Math.cos((-2 * Math.PI * k) / NFFT);
  bigI[k] = Math.sin((-2 * Math.PI * k) / NFFT);
}
const subR = [0, 1, 2].map(() => new Float64Array(M));
const subI = [0, 1, 2].map(() => new Float64Array(M));

/** FFT compleja de 6144 puntos (sin normalizar), en el lugar. */
export function fft6144(re, im) {
  for (let r = 0; r < 3; r++) {
    const sr = subR[r], si = subI[r];
    for (let m = 0; m < M; m++) {
      sr[m] = re[3 * m + r];
      si[m] = im[3 * m + r];
    }
    fft2048(sr, si);
  }
  for (let k = 0; k < NFFT; k++) {
    const km = k & (M - 1);
    const k1 = k % NFFT, k2 = (2 * k) % NFFT;
    // X[k] = F0[k] + W^k F1[k] + W^2k F2[k]
    const a1r = subR[1][km], a1i = subI[1][km];
    const a2r = subR[2][km], a2i = subI[2][km];
    re[k] = subR[0][km] + (a1r * bigR[k1] - a1i * bigI[k1]) + (a2r * bigR[k2] - a2i * bigI[k2]);
    im[k] = subI[0][km] + (a1r * bigI[k1] + a1i * bigR[k1]) + (a2r * bigI[k2] + a2i * bigR[k2]);
  }
}

const win = new Float64Array(NFFT);
for (let i = 0; i < NFFT; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / NFFT);

/** Igual que np.pad(x, mode="reflect"). */
function reflectIndex(i, n) {
  if (n === 1) return 0;
  const p = 2 * (n - 1);
  i = ((i % p) + p) % p;
  return i < n ? i : p - i;
}

const zr = new Float64Array(NFFT);
const zi = new Float64Array(NFFT);

/**
 * Espectrograma de un pedazo estéreo (CHUNK muestras) en el formato del modelo:
 * [L real, L imag, R real, R imag] × 3072 bins × 256 frames.
 */
export function chunkSpec(left, right, out) {
  const plane = DIMF * DIMT;
  for (let t = 0; t < DIMT; t++) {
    const start = t * HOP - NFFT / 2; // centrado
    for (let i = 0; i < NFFT; i++) {
      const j = reflectIndex(start + i, CHUNK);
      zr[i] = left[j] * win[i];
      zi[i] = right[j] * win[i];
    }
    fft6144(zr, zi);
    for (let k = 0; k < DIMF; k++) {
      const m = (NFFT - k) % NFFT;
      // Los dos canales salen de una sola FFT (audio real): L = (Z[k] + conj Z[N-k]) / 2, R = (Z[k] − conj Z[N-k]) / 2i
      const o = k * DIMT + t;
      out[o] = (zr[k] + zr[m]) / 2;
      out[plane + o] = (zi[k] - zi[m]) / 2;
      out[2 * plane + o] = (zi[k] + zi[m]) / 2;
      out[3 * plane + o] = (zr[m] - zr[k]) / 2;
    }
  }
}

const accL = new Float64Array(CHUNK + NFFT);
const accR = new Float64Array(CHUNK + NFFT);
const wsum = new Float64Array(CHUNK + NFFT);
for (let t = 0; t < DIMT; t++) for (let i = 0; i < NFFT; i++) wsum[t * HOP + i] += win[i] * win[i];

/**
 * Vuelve del espectrograma del modelo al audio (iSTFT centrado, como torch.istft) y suma la parte del
 * medio del pedazo (sin los TRIM de cada borde) en outL/outR a partir de `at`.
 */
export function chunkIstftAdd(spec, comp, outL, outR, at, limit) {
  const plane = DIMF * DIMT;
  accL.fill(0);
  accR.fill(0);
  for (let t = 0; t < DIMT; t++) {
    zr.fill(0);
    zi.fill(0);
    // Z = L + i·R con L y R hermíticos; los bins de 3072 en adelante van en cero (como hace UVR).
    for (let k = 0; k < DIMF; k++) {
      const o = k * DIMT + t;
      const lr = spec[o] * comp, li = spec[plane + o] * comp;
      const rr = spec[2 * plane + o] * comp, ri = spec[3 * plane + o] * comp;
      if (k === 0) {
        zr[0] = lr;
        zi[0] = rr;
        continue;
      }
      zr[k] = lr - ri;
      zi[k] = li + rr;
      zr[NFFT - k] = lr + ri;
      zi[NFFT - k] = -li + rr;
    }
    // IFFT = conj(FFT(conj(Z))) / N
    for (let i = 0; i < NFFT; i++) zi[i] = -zi[i];
    fft6144(zr, zi);
    const base = t * HOP;
    for (let i = 0; i < NFFT; i++) {
      const w = win[i] / NFFT;
      accL[base + i] += zr[i] * w;
      accR[base + i] += -zi[i] * w;
    }
  }
  // Sin el relleno del centrado (NFFT/2) y sin los TRIM de los bordes.
  for (let i = 0; i < GEN; i++) {
    const p = NFFT / 2 + TRIM + i;
    const dst = at + i;
    if (dst >= limit) break;
    const w = wsum[p] > 1e-8 ? wsum[p] : 1;
    outL[dst] = accL[p] / w;
    outR[dst] = accR[p] / w;
  }
}

/**
 * Separa voz e instrumental. `run(specFloat32)` corre el modelo y devuelve su salida (Float32Array).
 * Devuelve { vocals, instrumental } como Int16Array estéreo intercalado.
 */
export async function separateLite(left, right, run, onProgress) {
  const n = left.length;
  const toI16 = (v) => {
    const x = v < -1 ? -1 : v > 1 ? 1 : v;
    return x < 0 ? x * 0x8000 : x * 0x7fff;
  };
  // Salida directa en 16 bits; en float solo se guarda un pedazo a la vez (poca memoria).
  const vocals = new Int16Array(n * 2);
  const instrumental = new Int16Array(n * 2);
  const tmpL = new Float32Array(GEN);
  const tmpR = new Float32Array(GEN);
  const segL = new Float32Array(CHUNK);
  const segR = new Float32Array(CHUNK);
  const spec = new Float32Array(4 * DIMF * DIMT);
  const total = Math.ceil(n / GEN);
  for (let c = 0, i = 0; i < n; i += GEN, c++) {
    // El pedazo empieza TRIM antes (con ceros al principio del tema) para que lo útil quede en el medio.
    segL.fill(0);
    segR.fill(0);
    for (let j = 0; j < CHUNK; j++) {
      const src = i - TRIM + j;
      if (src >= 0 && src < n) {
        segL[j] = left[src];
        segR[j] = right[src];
      }
    }
    chunkSpec(segL, segR, spec);
    const out = await run(spec);
    const len = Math.min(GEN, n - i);
    chunkIstftAdd(out, COMPENSATE, tmpL, tmpR, 0, len);
    for (let j = 0; j < len; j++) {
      const s = i + j;
      instrumental[2 * s] = toI16(tmpL[j]);
      instrumental[2 * s + 1] = toI16(tmpR[j]);
      vocals[2 * s] = toI16(left[s] - tmpL[j]);
      vocals[2 * s + 1] = toI16(right[s] - tmpR[j]);
    }
    onProgress?.((c + 1) / total);
  }
  return { vocals, instrumental };
}

export const LITE = { NFFT, HOP, DIMF, DIMT, BINS, CHUNK, TRIM, GEN };
