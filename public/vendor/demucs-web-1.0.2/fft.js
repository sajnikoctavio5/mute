/**
 * Fast FFT/iFFT implementation using Cooley-Tukey radix-2 algorithm
 */

const fftTwiddles = new Map();
const ifftTwiddles = new Map();
const hannWindows = new Map();

function getFFTTwiddles(n) {
  if (fftTwiddles.has(n)) return fftTwiddles.get(n);
  const real = new Float32Array(n / 2);
  const imag = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    const angle = -2 * Math.PI * k / n;
    real[k] = Math.cos(angle);
    imag[k] = Math.sin(angle);
  }
  const twiddles = { real, imag };
  fftTwiddles.set(n, twiddles);
  return twiddles;
}

function getIFFTTwiddles(n) {
  if (ifftTwiddles.has(n)) return ifftTwiddles.get(n);
  const real = new Float32Array(n / 2);
  const imag = new Float32Array(n / 2);
  for (let k = 0; k < n / 2; k++) {
    const angle = 2 * Math.PI * k / n;
    real[k] = Math.cos(angle);
    imag[k] = Math.sin(angle);
  }
  const twiddles = { real, imag };
  ifftTwiddles.set(n, twiddles);
  return twiddles;
}

export function getHannWindow(size) {
  if (hannWindows.has(size)) return hannWindows.get(size);
  const window = new Float32Array(size);
  for (let i = 0; i < size; i++) {
    window[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / size));
  }
  hannWindows.set(size, window);
  return window;
}

function bitReverse(n, bits) {
  let result = 0;
  for (let i = 0; i < bits; i++) {
    result = (result << 1) | (n & 1);
    n >>= 1;
  }
  return result;
}

export function fft(realOut, imagOut, realIn, n) {
  const bits = Math.log2(n) | 0;
  const twiddles = getFFTTwiddles(n);

  for (let i = 0; i < n; i++) {
    const j = bitReverse(i, bits);
    realOut[i] = realIn[j];
    imagOut[i] = 0;
  }

  for (let size = 2; size <= n; size *= 2) {
    const halfSize = size / 2;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < halfSize; j++) {
        const k = j * step;
        const tReal = twiddles.real[k];
        const tImag = twiddles.imag[k];
        const idx1 = i + j;
        const idx2 = i + j + halfSize;
        const eReal = realOut[idx1];
        const eImag = imagOut[idx1];
        const oReal = realOut[idx2] * tReal - imagOut[idx2] * tImag;
        const oImag = realOut[idx2] * tImag + imagOut[idx2] * tReal;
        realOut[idx1] = eReal + oReal;
        imagOut[idx1] = eImag + oImag;
        realOut[idx2] = eReal - oReal;
        imagOut[idx2] = eImag - oImag;
      }
    }
  }
}

export function ifft(realOut, imagOut, realIn, imagIn, n) {
  const bits = Math.log2(n) | 0;
  const twiddles = getIFFTTwiddles(n);

  for (let i = 0; i < n; i++) {
    const j = bitReverse(i, bits);
    realOut[i] = realIn[j];
    imagOut[i] = imagIn[j];
  }

  for (let size = 2; size <= n; size *= 2) {
    const halfSize = size / 2;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0; j < halfSize; j++) {
        const k = j * step;
        const tReal = twiddles.real[k];
        const tImag = twiddles.imag[k];
        const idx1 = i + j;
        const idx2 = i + j + halfSize;
        const eReal = realOut[idx1];
        const eImag = imagOut[idx1];
        const oReal = realOut[idx2] * tReal - imagOut[idx2] * tImag;
        const oImag = realOut[idx2] * tImag + imagOut[idx2] * tReal;
        realOut[idx1] = eReal + oReal;
        imagOut[idx1] = eImag + oImag;
        realOut[idx2] = eReal - oReal;
        imagOut[idx2] = eImag - oImag;
      }
    }
  }

  for (let i = 0; i < n; i++) {
    realOut[i] /= n;
    imagOut[i] /= n;
  }
}

export function stft(signal, fftSize, hopSize) {
  const numFrames = Math.floor((signal.length - fftSize) / hopSize) + 1;
  const numBins = fftSize / 2 + 1;
  const window = getHannWindow(fftSize);
  const scale = 1.0 / Math.sqrt(fftSize);

  const specReal = new Float32Array(numFrames * numBins);
  const specImag = new Float32Array(numFrames * numBins);
  const frameReal = new Float32Array(fftSize);
  const frameImag = new Float32Array(fftSize);
  const windowedFrame = new Float32Array(fftSize);

  for (let frame = 0; frame < numFrames; frame++) {
    const start = frame * hopSize;
    for (let i = 0; i < fftSize; i++) {
      windowedFrame[i] = signal[start + i] * window[i];
    }
    fft(frameReal, frameImag, windowedFrame, fftSize);
    const outOffset = frame * numBins;
    for (let k = 0; k < numBins; k++) {
      specReal[outOffset + k] = frameReal[k] * scale;
      specImag[outOffset + k] = frameImag[k] * scale;
    }
  }

  return { real: specReal, imag: specImag, numFrames, numBins };
}

export function istft(specReal, specImag, numFrames, numBins, fftSize, hopSize, length) {
  const outputLength = length || (numFrames - 1) * hopSize + fftSize;
  const output = new Float32Array(outputLength);
  const windowSum = new Float32Array(outputLength);
  const window = getHannWindow(fftSize);
  const scale = Math.sqrt(fftSize);

  const fullReal = new Float32Array(fftSize);
  const fullImag = new Float32Array(fftSize);
  const outReal = new Float32Array(fftSize);
  const outImag = new Float32Array(fftSize);

  for (let frame = 0; frame < numFrames; frame++) {
    fullReal.fill(0);
    fullImag.fill(0);

    for (let k = 0; k < numBins; k++) {
      fullReal[k] = specReal[frame * numBins + k];
      fullImag[k] = specImag[frame * numBins + k];
    }

    for (let k = 1; k < numBins - 1; k++) {
      fullReal[fftSize - k] = fullReal[k];
      fullImag[fftSize - k] = -fullImag[k];
    }

    ifft(outReal, outImag, fullReal, fullImag, fftSize);

    const start = frame * hopSize;
    for (let i = 0; i < fftSize && start + i < outputLength; i++) {
      output[start + i] += outReal[i] * window[i] * scale;
      windowSum[start + i] += window[i] * window[i];
    }
  }

  for (let i = 0; i < outputLength; i++) {
    if (windowSum[i] > 1e-8) {
      output[i] /= windowSum[i];
    }
  }

  return output;
}

export function reflectPad(signal, padLeft, padRight) {
  const length = signal.length;
  const output = new Float32Array(padLeft + length + padRight);

  for (let i = 0; i < padLeft; i++) {
    const srcIdx = Math.min(padLeft - i, length - 1);
    output[i] = signal[srcIdx];
  }

  output.set(signal, padLeft);

  for (let i = 0; i < padRight; i++) {
    const srcIdx = Math.max(0, length - 2 - i);
    output[padLeft + length + i] = signal[srcIdx];
  }

  return output;
}

/* ------------------------------------------------------------------
   Agregado por MUTE (más rápido, mismo resultado):
   - Tabla de bit-reversal guardada (antes se calculaba por cada muestra).
   - STFT / iSTFT de los dos canales juntos con una sola FFT compleja: como el audio es real,
     izquierda va en la parte real y derecha en la imaginaria, y después se separan.
   ------------------------------------------------------------------ */

const bitRevTables = new Map();
function getBitRev(n) {
  let t = bitRevTables.get(n);
  if (t) return t;
  const bits = Math.log2(n) | 0;
  t = new Uint32Array(n);
  for (let i = 0; i < n; i++) t[i] = bitReverse(i, bits);
  bitRevTables.set(n, t);
  return t;
}

/** FFT compleja en el lugar (sin escalar). inverse = true usa los giros al revés. */
function fftInPlace(re, im, n, inverse) {
  const rev = getBitRev(n);
  for (let i = 0; i < n; i++) {
    const j = rev[i];
    if (j > i) {
      let t = re[i]; re[i] = re[j]; re[j] = t;
      t = im[i]; im[i] = im[j]; im[j] = t;
    }
  }
  const tw = inverse ? getIFFTTwiddles(n) : getFFTTwiddles(n);
  const twr = tw.real, twi = tw.imag;
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    const step = n / size;
    for (let i = 0; i < n; i += size) {
      for (let j = 0, k = 0; j < half; j++, k += step) {
        const a = i + j, b = a + half;
        const tr = re[b] * twr[k] - im[b] * twi[k];
        const ti = re[b] * twi[k] + im[b] * twr[k];
        re[b] = re[a] - tr; im[b] = im[a] - ti;
        re[a] += tr; im[a] += ti;
      }
    }
  }
}

/** STFT de los dos canales a la vez. Mismo formato que stft() para cada canal. */
export function stftStereo(left, right, fftSize, hopSize) {
  const numFrames = Math.floor((left.length - fftSize) / hopSize) + 1;
  const numBins = fftSize / 2 + 1;
  const window = getHannWindow(fftSize);
  const scale = 0.5 / Math.sqrt(fftSize);
  const lr = new Float32Array(numFrames * numBins), li = new Float32Array(numFrames * numBins);
  const rr = new Float32Array(numFrames * numBins), ri = new Float32Array(numFrames * numBins);
  const re = new Float64Array(fftSize), im = new Float64Array(fftSize);
  for (let frame = 0; frame < numFrames; frame++) {
    const start = frame * hopSize;
    for (let i = 0; i < fftSize; i++) {
      re[i] = left[start + i] * window[i];
      im[i] = right[start + i] * window[i];
    }
    fftInPlace(re, im, fftSize, false);
    const o = frame * numBins;
    for (let k = 0; k < numBins; k++) {
      const m = (fftSize - k) & (fftSize - 1);
      // L = (Z[k] + conj(Z[N-k])) / 2 ; R = (Z[k] - conj(Z[N-k])) / 2i
      lr[o + k] = (re[k] + re[m]) * scale;
      li[o + k] = (im[k] - im[m]) * scale;
      rr[o + k] = (im[k] + im[m]) * scale;
      ri[o + k] = (re[m] - re[k]) * scale;
    }
  }
  return {
    left: { real: lr, imag: li, numFrames, numBins },
    right: { real: rr, imag: ri, numFrames, numBins },
  };
}

const windowSums = new Map();
function getWindowSum(numFrames, fftSize, hopSize, outputLength) {
  const key = `${numFrames}:${fftSize}:${hopSize}:${outputLength}`;
  let ws = windowSums.get(key);
  if (ws) return ws;
  const window = getHannWindow(fftSize);
  ws = new Float32Array(outputLength);
  for (let f = 0; f < numFrames; f++) {
    const start = f * hopSize;
    for (let i = 0; i < fftSize && start + i < outputLength; i++) ws[start + i] += window[i] * window[i];
  }
  windowSums.set(key, ws);
  return ws;
}

/** iSTFT de los dos canales a la vez. Devuelve { left, right } como istft() para cada uno. */
export function istftStereo(lRe, lIm, rRe, rIm, numFrames, numBins, fftSize, hopSize, length) {
  const outputLength = length || (numFrames - 1) * hopSize + fftSize;
  const outL = new Float32Array(outputLength);
  const outR = new Float32Array(outputLength);
  const window = getHannWindow(fftSize);
  const scale = Math.sqrt(fftSize) / fftSize;
  const re = new Float64Array(fftSize), im = new Float64Array(fftSize);
  const nyq = numBins - 1;

  for (let frame = 0; frame < numFrames; frame++) {
    const o = frame * numBins;
    // Z[k] = L[k] + i·R[k], con L y R extendidos de forma hermítica (k > N/2 → conjugado de N-k).
    for (let k = 1; k < nyq; k++) {
      re[k] = lRe[o + k] - rIm[o + k];
      im[k] = lIm[o + k] + rRe[o + k];
    }
    // En DC y Nyquist la parte imaginaria no cambia la salida real de istft(): se deja afuera
    // para que no se mezcle un canal con el otro.
    re[0] = lRe[o];
    im[0] = rRe[o];
    re[nyq] = lRe[o + nyq];
    im[nyq] = rRe[o + nyq];
    for (let k = 1; k < nyq; k++) {
      // conj(L[k]) + i·conj(R[k])
      re[fftSize - k] = lRe[o + k] + rIm[o + k];
      im[fftSize - k] = -lIm[o + k] + rRe[o + k];
    }
    fftInPlace(re, im, fftSize, true);
    const start = frame * hopSize;
    const end = Math.min(fftSize, outputLength - start);
    for (let i = 0; i < end; i++) {
      const w = window[i] * scale;
      outL[start + i] += re[i] * w;
      outR[start + i] += im[i] * w;
    }
  }
  const ws = getWindowSum(numFrames, fftSize, hopSize, outputLength);
  for (let i = 0; i < outputLength; i++) {
    if (ws[i] > 1e-8) {
      outL[i] /= ws[i];
      outR[i] /= ws[i];
    }
  }
  return { left: outL, right: outR };
}
