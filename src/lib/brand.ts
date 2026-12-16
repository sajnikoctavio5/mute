/*
  Identidad MUTE, dirección B: "la onda que se corta".
  Una onda de barras que se apaga y termina en una línea plana naranja justo antes de la palabra:
  el silencio es el logo. Lema: "Desmuteá el under".

  Este archivo no depende de React: lo usan el logo de la interfaz, el ícono de la app
  y las imágenes que se generan para compartir (WhatsApp, Instagram).
*/

export const BRAND = {
  carbon: "#141310",
  grafito: "#1B1A17",
  naranja: "#E4572E",
  hueso: "#ECE7DC",
  grisOnda: "#3B3832",
  grisTexto: "#918B7F",
  /** Verde señal: SOLO para "nuevo" o "en vivo". */
  senal: "#8DBF6A",
  lema: "Desmuteá el under",
} as const;

export type MarkBar = { x: number; h: number; w: number; tone: "hueso" | "naranja" | "gris" };

/** Alto del dibujo de la marca (unidades del viewBox). La línea plana va en el medio. */
export const MARK_H = 140;
const STEP = 15;
const BAR_W = 8;

// Las 13 barras del boceto B, en orden: blancas y naranjas alternadas en el centro.
const HEIGHTS = [38, 70, 110, 64, 126, 90, 140, 76, 118, 50, 94, 36, 58];
const ORANGE = new Set([2, 4, 6, 8]);

/** Barras de la marca completa (para tamaños medianos y grandes). */
export const MARK_BARS: MarkBar[] = [
  ...HEIGHTS.map((h, i) => ({ x: i * STEP, h, w: BAR_W, tone: (ORANGE.has(i) ? "naranja" : "hueso") as MarkBar["tone"] })),
  // La onda se apaga: dos restos grises antes del corte
  { x: 13 * STEP, h: 22, w: BAR_W, tone: "gris" },
  { x: 14 * STEP, h: 10, w: BAR_W - 1, tone: "gris" },
];

/** Línea plana naranja (el silencio) y ancho total de la marca completa. */
export const MARK_LINE = { x1: 14 * STEP + BAR_W + 2, x2: 14 * STEP + BAR_W + 2 + 52, thickness: 4 };
export const MARK_W = MARK_LINE.x2;

/**
 * Versión corta para tamaños chicos (favicon, ícono de la app): las mismas reglas
 * (blanco y naranja que se apagan en gris y una línea plana), con menos barras para que se lea.
 */
export const MARK_BARS_COMPACT: MarkBar[] = [
  { x: 0, h: 64, w: 14, tone: "hueso" },
  { x: 24, h: 118, w: 14, tone: "naranja" },
  { x: 48, h: 140, w: 14, tone: "hueso" },
  { x: 72, h: 100, w: 14, tone: "naranja" },
  { x: 96, h: 40, w: 14, tone: "gris" },
];
export const MARK_LINE_COMPACT = { x1: 116, x2: 158, thickness: 8 };
export const MARK_W_COMPACT = MARK_LINE_COMPACT.x2;

export function toneColor(tone: MarkBar["tone"]) {
  return tone === "naranja" ? BRAND.naranja : tone === "gris" ? BRAND.grisOnda : BRAND.hueso;
}

/**
 * Onda "de mentira" pero estable para un tema (siempre la misma para el mismo id):
 * se usa en las imágenes para compartir, donde no se puede leer el MP3.
 */
export function seededWave(seed: string, count: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    return ((h >>> 0) % 1000) / 1000;
  };
  // Envolvente de tema: entra suave, sube al drop y baja al final
  return Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    const env = 0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.6;
    return Math.max(0.08, Math.min(1, env * (0.45 + 0.55 * rand())));
  });
}
