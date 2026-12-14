/*
  Íconos para crear portadas (dibujos propios de MUTE, minimalistas, en una grilla de 24 × 24).
  Cada ícono es una lista de trazos SVG: "stroke" se dibuja con línea, "fill" se rellena.
  Los usa el creador de portadas (canvas, con Path2D) y la grilla para elegir (SVG).
*/

export type IconPart = { d: string; fill?: boolean };
export type CoverIcon = { id: string; label: string; parts: IconPart[] };

/** Elipse como trazo SVG. */
const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const circle = (cx: number, cy: number, r: number) => ell(cx, cy, r, r);

/** Corazón chiquito centrado en (x, y). */
const heart = (x: number, y: number, s: number) =>
  `M${x} ${y + s * 0.9}C${x - s * 1.7} ${y - s * 0.15} ${x - s * 0.85} ${y - s * 1.35} ${x} ${y - s * 0.4}` +
  `C${x + s * 0.85} ${y - s * 1.35} ${x + s * 1.7} ${y - s * 0.15} ${x} ${y + s * 0.9}Z`;

/** Estrella de 5 puntas. */
function star(cx: number, cy: number, r: number, inner: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? inner : r;
    return `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
}

/** Tecladito: dos octavas cortas, teclas blancas en línea y negras rellenas. */
function keyboard(): IconPart[] {
  const x0 = 3;
  const w = 18 / 7;
  const lines = Array.from(
    { length: 6 },
    (_, i) => `M${(x0 + (i + 1) * w).toFixed(2)} 7v10`,
  ).join("");
  const blacks = [1, 2, 4, 5, 6]
    .map((i) => {
      const x = x0 + i * w - 0.8;
      return `M${x.toFixed(2)} 7h1.6v5.6h-1.6Z`;
    })
    .join("");
  return [{ d: "M3 7h18v10H3Z" + lines }, { d: blacks, fill: true }];
}

export const COVER_ICONS: CoverIcon[] = [
  {
    id: "cadena",
    label: "Cadena",
    parts: [
      {
        d: ell(5.6, 12, 4.1, 3) + ell(12, 12, 2.5, 4.6) + ell(18.4, 12, 4.1, 3),
      },
    ],
  },
  { id: "teclado", label: "Tecladito", parts: keyboard() },
  {
    id: "enamorada",
    label: "Enamorada",
    parts: [
      { d: circle(12, 12, 9) + "M8 14.6q4 3.6 8 0" },
      { d: heart(8.9, 10, 1.5) + heart(15.1, 10, 1.5), fill: true },
    ],
  },
  {
    id: "triste",
    label: "Triste",
    parts: [
      { d: circle(12, 12, 9) + "M8.5 16.6q3.5-3.2 7 0" },
      {
        d:
          circle(9, 10, 1.1) +
          circle(15, 10, 1.1) +
          "M8.6 12.4q-.9 1.6 0 2.2q.9-.6 0-2.2Z",
        fill: true,
      },
    ],
  },
  {
    id: "auto",
    label: "Auto",
    parts: [
      {
        d:
          "M2.5 15.5H3.6M7.6 15.5h8.6M20.2 15.5h1.3v-2c0-.7-.5-1.3-1.2-1.4l-3.4-.6-3-2.4c-.5-.4-1.1-.6-1.7-.6H8.7" +
          "c-.7 0-1.4.3-1.9.8L4.6 11.4l-1.3.4c-.5.2-.8.6-.8 1.1v2.6" +
          "M7.2 11.4h10" +
          circle(5.6, 15.5, 2) +
          circle(18.2, 15.5, 2),
      },
    ],
  },
  {
    id: "plata",
    label: "Plata",
    parts: [
      {
        d:
          "M12 3v18M16.4 7.6c-.6-1.5-2.3-2.6-4.4-2.6-2.6 0-4.4 1.4-4.4 3.3 0 4.7 8.9 2.5 8.9 7.2 0 2-1.9 3.5-4.5 3.5" +
          "-2.3 0-4.1-1.1-4.7-2.8",
      },
    ],
  },
  {
    id: "billetes",
    label: "Billetes",
    parts: [
      {
        d:
          "M2.5 7h19v10h-19ZM5.5 7a3 3 0 0 1-3 3M18.5 7a3 3 0 0 0 3 3M5.5 17a3 3 0 0 0-3-3M18.5 17a3 3 0 0 1 3-3" +
          circle(12, 12, 2.4),
      },
    ],
  },
  {
    id: "diamante",
    label: "Diamante",
    parts: [
      { d: "M6.5 4h11l4 5-9.5 11L2.5 9ZM2.5 9h19M9.5 4 8 9l4 11 4-11-1.5-5" },
    ],
  },
  {
    id: "fuego",
    label: "Fuego",
    parts: [
      {
        d:
          "M12 21.5c4.2 0 7-2.7 7-6.4 0-3.9-2.6-6.3-4.3-9.6-.6 2-1.6 3.3-2.8 3.9C12.3 6.6 10.8 4 8.4 2.5" +
          "c.4 4-3.4 6.5-3.4 12.6 0 3.7 2.8 6.4 7 6.4Z",
      },
    ],
  },
  {
    id: "corona",
    label: "Corona",
    parts: [
      { d: "M3.5 18.5h17M4.5 16 3.5 7.5l5 4 3.5-6.5 3.5 6.5 5-4-1 8.5Z" },
    ],
  },
  {
    id: "rayo",
    label: "Rayo",
    parts: [{ d: "M13.5 2.5 4.5 14h7l-1 7.5 9-11.5h-7Z" }],
  },
  {
    id: "calavera",
    label: "Calavera",
    parts: [
      {
        d: "M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.6 3 5.8V20.5h10v-3.7c1.8-1.2 3-3.2 3-5.8a8 8 0 0 0-8-8ZM10 20.5v-2.2M14 20.5v-2.2",
      },
      {
        d: circle(9, 11.6, 1.8) + circle(15, 11.6, 1.8) + "M12 14l-1 2h2Z",
        fill: true,
      },
    ],
  },
  {
    id: "micro",
    label: "Micrófono",
    parts: [
      {
        d: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5M8.5 21h7",
      },
    ],
  },
  {
    id: "auris",
    label: "Auriculares",
    parts: [
      {
        d: "M4 15.5V12a8 8 0 0 1 16 0v3.5M4 14h3v6.5H5a1 1 0 0 1-1-1ZM20 14h-3v6.5h2a1 1 0 0 0 1-1Z",
      },
    ],
  },
  {
    id: "roto",
    label: "Corazón roto",
    parts: [{ d: heart(12, 13, 7) + "M12 10.2l-1.8 3 2.8 2.2-2.2 3.2" }],
  },
  {
    id: "luna",
    label: "Luna",
    parts: [{ d: "M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z" }],
  },
  { id: "estrella", label: "Estrella", parts: [{ d: star(12, 12.4, 9, 3.8) }] },
  {
    id: "vinilo",
    label: "Vinilo",
    parts: [
      {
        d:
          circle(12, 12, 9) +
          circle(12, 12, 3) +
          "M12 5.5a6.5 6.5 0 0 1 6.5 6.5",
      },
      { d: circle(12, 12, 0.9), fill: true },
    ],
  },
  {
    id: "ojo",
    label: "Ojo",
    parts: [
      {
        d: "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z",
      },
      { d: circle(12, 12, 2.8), fill: true },
    ],
  },
  {
    id: "gota",
    label: "Gota",
    parts: [
      {
        d: "M12 2.8S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8Z",
      },
    ],
  },
];

/** Colores de fondo y de ícono sugeridos (paleta de MUTE + algunos del under). */
export const COVER_COLORS = [
  { id: "carbon", hex: "#121212", label: "Carbón" },
  { id: "grafito", hex: "#1C1C1E", label: "Grafito" },
  { id: "naranja", hex: "#FF4D2D", label: "Naranja" },
  { id: "hueso", hex: "#F5F5F7", label: "Hueso" },
  { id: "senal", hex: "#3DDC84", label: "Verde señal" },
  { id: "amarillo", hex: "#FFD60A", label: "Amarillo" },
  { id: "rojo", hex: "#D7263D", label: "Rojo" },
  { id: "azul", hex: "#2D6BFF", label: "Azul" },
  { id: "rosa", hex: "#FF8FAB", label: "Rosa" },
  { id: "cemento", hex: "#8A8A85", label: "Cemento" },
];

/** Color de ícono que se lee bien sobre un fondo (claro sobre oscuro y al revés). */
export function contrastOn(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.6 ? "#121212" : "#F5F5F7";
}
