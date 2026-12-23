/*
  Corta un pedazo de un mp3 sin volver a comprimirlo: un mp3 es una fila de cuadros de ~26 ms y alcanza con
  quedarse con los del fragmento. Es instantáneo, no pierde calidad y hace que se suba solo ese pedacito
  (el tema inédito nunca sale del celu).
  Matemática pura: anda también en Node, para probarlo.
*/

const BITRATES_V1 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320];
const BITRATES_V2 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
const RATES = [44100, 48000, 32000];

type Frame = { size: number; seconds: number; version: number; rate: number; sideInfo: number };

/** Lee el encabezado de un cuadro MPEG capa III. Null si ahí no empieza uno válido. */
function readFrame(b: Uint8Array, i: number): Frame | null {
  if (i + 4 > b.length || b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[i + 1] >> 3) & 3; // 3 = MPEG1, 2 = MPEG2, 0 = MPEG2.5
  const layer = (b[i + 1] >> 1) & 3; // 1 = capa III
  const bitrateIndex = b[i + 2] >> 4;
  const rateIndex = (b[i + 2] >> 2) & 3;
  if (version === 1 || layer !== 1 || bitrateIndex === 0 || bitrateIndex === 15 || rateIndex === 3) return null;
  const v1 = version === 3;
  const rate = RATES[rateIndex] / (v1 ? 1 : version === 2 ? 2 : 4);
  const bitrate = (v1 ? BITRATES_V1 : BITRATES_V2)[bitrateIndex] * 1000;
  const samples = v1 ? 1152 : 576;
  const padding = (b[i + 2] >> 1) & 1;
  const mono = b[i + 3] >> 6 === 3;
  return {
    size: Math.floor((samples / 8) * (bitrate / rate)) + padding,
    seconds: samples / rate,
    version,
    rate,
    sideInfo: v1 ? (mono ? 17 : 32) : mono ? 9 : 17,
  };
}

/** Saltea la etiqueta ID3v2 del principio (título, tapa…), si hay. */
function skipId3(b: Uint8Array) {
  if (b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return 0;
  return 10 + (((b[6] & 127) << 21) | ((b[7] & 127) << 14) | ((b[8] & 127) << 7) | (b[9] & 127)) + (b[5] & 0x10 ? 10 : 0);
}

/** Primer cuadro de verdad: tiene que seguirle otro igual (evita falsos encabezados dentro de otros datos). */
function findFrame(b: Uint8Array, from: number) {
  for (let i = from; i < b.length - 4; i++) {
    const f = readFrame(b, i);
    if (!f) continue;
    const next = readFrame(b, i + f.size);
    if (next && next.rate === f.rate && next.version === f.version) return i;
  }
  return -1;
}

/** El primer cuadro puede ser un índice sin sonido (Xing/Info/VBRI): no cuenta para el tiempo. */
function isInfoFrame(b: Uint8Array, i: number, f: Frame) {
  const tag = (o: number) => String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]);
  return ["Xing", "Info"].includes(tag(i + 4 + f.sideInfo)) || tag(i + 36) === "VBRI";
}

/** Los bytes del fragmento [start, start + duration] en segundos. Tira error si el archivo no es un mp3 legible. */
export function cutMp3(b: Uint8Array, start: number, duration: number): Uint8Array<ArrayBuffer> {
  let i = findFrame(b, skipId3(b));
  if (i < 0) throw new Error("mp3_ilegible");
  const first = readFrame(b, i)!;
  if (isInfoFrame(b, i, first)) i += first.size;

  let time = 0;
  let from = -1;
  while (i < b.length - 4) {
    const f = readFrame(b, i);
    if (!f) {
      // Basura en el medio: se busca el próximo cuadro.
      const next = findFrame(b, i + 1);
      if (next < 0) break;
      if (from >= 0) break;
      i = next;
      continue;
    }
    if (time >= start + duration) break;
    if (from < 0 && time + f.seconds > start) from = i;
    time += f.seconds;
    i += f.size;
  }
  if (from < 0 || i <= from) throw new Error("mp3_ilegible");
  return b.slice(from, Math.min(i, b.length)) as Uint8Array<ArrayBuffer>;
}
