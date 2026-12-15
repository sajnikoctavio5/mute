/*
  Íconos para crear portadas (dibujos propios de MUTE, minimalistas, en una grilla de 24 × 24).
  Cada ícono es una lista de trazos SVG: "stroke" se dibuja con línea, "fill" se rellena.
  Los usa el creador de portadas (canvas, con Path2D) y la grilla para elegir (SVG).
  Nada de logos de marcas: son todos dibujos propios (los logos ajenos son marcas registradas).
*/

export type IconPart = { d: string; fill?: boolean; evenodd?: boolean };
export type IconCategory =
  | "musica"
  | "caras"
  | "simbolos"
  | "calle"
  | "naturaleza"
  | "formas"
  | "mios";
export type CoverIcon = {
  id: string;
  label: string;
  category: IconCategory;
  parts: IconPart[];
};

export const ICON_CATEGORIES: { id: IconCategory; label: string }[] = [
  { id: "musica", label: "Música" },
  { id: "caras", label: "Caras" },
  { id: "simbolos", label: "Símbolos" },
  { id: "calle", label: "Calle" },
  { id: "naturaleza", label: "Naturaleza" },
  { id: "formas", label: "Formas" },
  { id: "mios", label: "Mis íconos" },
];

const f = (n: number) => +n.toFixed(2);

/** Elipse como trazo SVG. */
const ell = (cx: number, cy: number, rx: number, ry: number) =>
  `M${f(cx - rx)} ${f(cy)}a${rx} ${ry} 0 1 0 ${f(2 * rx)} 0a${rx} ${ry} 0 1 0 ${f(-2 * rx)} 0Z`;
const circle = (cx: number, cy: number, r: number) => ell(cx, cy, r, r);

/** Elipse girada (grados). */
function ellRot(cx: number, cy: number, rx: number, ry: number, deg: number) {
  const a = (deg * Math.PI) / 180;
  const x1 = f(cx - rx * Math.cos(a));
  const y1 = f(cy - rx * Math.sin(a));
  const x2 = f(cx + rx * Math.cos(a));
  const y2 = f(cy + rx * Math.sin(a));
  return `M${x1} ${y1}A${rx} ${ry} ${deg} 1 0 ${x2} ${y2}A${rx} ${ry} ${deg} 1 0 ${x1} ${y1}Z`;
}

/** Corazón centrado en (x, y). */
const heart = (x: number, y: number, s: number) =>
  `M${x} ${f(y + s * 0.9)}C${f(x - s * 1.7)} ${f(y - s * 0.15)} ${f(x - s * 0.85)} ${f(y - s * 1.35)} ${x} ${f(y - s * 0.4)}` +
  `C${f(x + s * 0.85)} ${f(y - s * 1.35)} ${f(x + s * 1.7)} ${f(y - s * 0.15)} ${x} ${f(y + s * 0.9)}Z`;

/** Estrella de n puntas. */
function star(cx: number, cy: number, r: number, inner: number, n = 5) {
  const pts = Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n;
    const rr = i % 2 ? inner : r;
    return `${f(cx + rr * Math.cos(a))} ${f(cy + rr * Math.sin(a))}`;
  });
  return `M${pts.join("L")}Z`;
}

/** Polígono regular. */
function polygon(n: number, cx: number, cy: number, r: number, rotDeg = -90) {
  const pts = Array.from({ length: n }, (_, i) => {
    const a = ((rotDeg + (i * 360) / n) * Math.PI) / 180;
    return `${f(cx + r * Math.cos(a))} ${f(cy + r * Math.sin(a))}`;
  });
  return `M${pts.join("L")}Z`;
}

/** Rayos (líneas desde el centro) entre dos radios. */
function rays(n: number, cx: number, cy: number, r1: number, r2: number, startDeg = -90, spanDeg = 360) {
  const step = spanDeg === 360 ? spanDeg / n : spanDeg / (n - 1);
  return Array.from({ length: n }, (_, i) => {
    const a = ((startDeg + i * step) * Math.PI) / 180;
    return `M${f(cx + r1 * Math.cos(a))} ${f(cy + r1 * Math.sin(a))}L${f(cx + r2 * Math.cos(a))} ${f(cy + r2 * Math.sin(a))}`;
  }).join("");
}

const rect = (x: number, y: number, w: number, h: number) =>
  `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}Z`;

/** Tecladito: teclas blancas en línea y negras rellenas. */
function keyboard(): IconPart[] {
  const x0 = 3;
  const w = 18 / 7;
  const lines = Array.from({ length: 6 }, (_, i) => `M${f(x0 + (i + 1) * w)} 7v10`).join("");
  const blacks = [1, 2, 4, 5, 6].map((i) => rect(x0 + i * w - 0.8, 7, 1.6, 5.6)).join("");
  return [{ d: "M3 7h18v10H3Z" + lines }, { d: blacks, fill: true }];
}

/** Pads 4 × 4 con algunos prendidos (como un secuenciador). */
function pads(): IconPart[] {
  const on = new Set([0, 5, 6, 10, 15, 3, 12]);
  let off = "";
  let lit = "";
  for (let i = 0; i < 16; i++) {
    const x = 3.4 + (i % 4) * 4.8;
    const y = 3.4 + Math.floor(i / 4) * 4.8;
    const r = rect(x, y, 2.8, 2.8);
    if (on.has(i)) lit += r;
    else off += r;
  }
  return [{ d: off }, { d: lit, fill: true }];
}

function spiral() {
  let d = "";
  for (let i = 0; i <= 140; i++) {
    const t = (i / 140) * Math.PI * 2 * 3.1;
    const r = 0.4 + t * 0.43;
    d += `${i ? "L" : "M"}${f(12 + r * Math.cos(t))} ${f(12 + r * Math.sin(t))}`;
  }
  return d;
}

function checker() {
  let d = "";
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) if ((i + j) % 2 === 0) d += rect(4 + i * 4, 4 + j * 4, 4, 4);
  return d;
}

const face = circle(12, 12, 9);
const eyes = circle(9, 10, 1.1) + circle(15, 10, 1.1);

export const COVER_ICONS: CoverIcon[] = [
  // ───────── Música / instrumentos ─────────
  { id: "micro", label: "Micrófono", category: "musica", parts: [{ d: "M9 6a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0ZM5.5 11a6.5 6.5 0 0 0 13 0M12 17.5v3.5M8.5 21h7" }] },
  { id: "auris", label: "Auriculares", category: "musica", parts: [{ d: "M4 15.5V12a8 8 0 0 1 16 0v3.5M4 14h3v6.5H5a1 1 0 0 1-1-1ZM20 14h-3v6.5h2a1 1 0 0 0 1-1Z" }] },
  { id: "teclado", label: "Tecladito", category: "musica", parts: keyboard() },
  { id: "pads", label: "Pads", category: "musica", parts: pads() },
  {
    id: "vinilo",
    label: "Vinilo",
    category: "musica",
    parts: [{ d: circle(12, 12, 9) + circle(12, 12, 3) + "M12 5.5a6.5 6.5 0 0 1 6.5 6.5" }, { d: circle(12, 12, 0.9), fill: true }],
  },
  {
    id: "casete",
    label: "Casete",
    category: "musica",
    parts: [{ d: rect(2.5, 5.5, 19, 13) + "M5 8.2h14" + circle(8, 12.2, 1.9) + circle(16, 12.2, 1.9) + "M9.9 12.2h4.2M6.5 18.5l1.4-2.6h8.2l1.4 2.6" }],
  },
  {
    id: "parlante",
    label: "Parlante",
    category: "musica",
    parts: [{ d: rect(5, 2.5, 14, 19) + circle(12, 14.6, 3.8) + circle(12, 7, 1.6) }, { d: circle(12, 14.6, 1.1), fill: true }],
  },
  {
    id: "guitarra",
    label: "Guitarra",
    category: "musica",
    parts: [
      {
        d:
          "M10.6 2h2.8v3.2h-2.8ZM11 5.2v7.1M13 5.2v7.1" +
          "M12 12.3c-1-1.5-4.6-1.7-4.9.8-.2 1.6 1 2.3 1 3.2-1.8.6-2.6 2-2.4 3.4.3 2 2.6 2.6 6.3 2.6s6-.6 6.3-2.6c.2-1.4-.6-2.8-2.4-3.4 0-.9 1.2-1.6 1-3.2-.3-2.5-3.9-2.3-4.9-.8Z" +
          "M10.4 20h3.2",
      },
      { d: circle(12, 16.8, 1.3), fill: true },
    ],
  },
  {
    id: "redoblante",
    label: "Redoblante",
    category: "musica",
    parts: [{ d: ell(12, 10, 8, 2.6) + "M4 10v7M20 10v7M4 17a8 2.6 0 0 0 16 0M8 12.4v6.8M12 12.6v7M16 12.4v6.8M6.5 2.5l5 6M17.5 2.5l-5 6" }],
  },
  {
    id: "perilla",
    label: "Perilla",
    category: "musica",
    parts: [{ d: circle(12, 12, 6.5) + rays(7, 12, 12, 8.6, 10.4, 135, 270) }, { d: "M12 12 7.8 7.8", fill: false }],
  },
  {
    id: "faders",
    label: "Faders",
    category: "musica",
    parts: [{ d: "M6 3v18M12 3v18M18 3v18" }, { d: rect(4, 13, 4, 2.6) + rect(10, 6, 4, 2.6) + rect(16, 10, 4, 2.6), fill: true }],
  },
  {
    id: "ecualizador",
    label: "Ecualizador",
    category: "musica",
    parts: [{ d: rect(3, 14, 2.2, 6) + rect(7.2, 8, 2.2, 12) + rect(11.4, 4, 2.2, 16) + rect(15.6, 11, 2.2, 9) + rect(19.8, 7, 2.2, 13), fill: true }],
  },
  { id: "onda", label: "Onda", category: "musica", parts: [{ d: "M2 12c1.5-6 3.5-6 5 0s3.5 6 5 0 3.5-6 5 0 3.5 6 5 0" }] },
  {
    id: "nota",
    label: "Notas",
    category: "musica",
    parts: [{ d: "M9 17V5.5l10-2.2V15M9 9l10-2.2" }, { d: ell(6.6, 17, 2.5, 2) + ell(16.6, 15, 2.5, 2), fill: true }],
  },
  { id: "metronomo", label: "Metrónomo", category: "musica", parts: [{ d: "M8.5 3h7l4 18h-15ZM5.6 16h12.8M12 16l4.5-10.5" }, { d: circle(14.6, 10.4, 1.1), fill: true }] },
  { id: "plug", label: "Cable", category: "musica", parts: [{ d: "M12 2v4M9 6h6v6H9ZM10.2 12h3.6v3h-3.6ZM12 15v2.5c0 2.2 1.7 4 4 4h3.5" }] },

  // ───────── Caras ─────────
  {
    id: "feliz",
    label: "Feliz",
    category: "caras",
    parts: [{ d: face + "M8 14q4 4 8 0" }, { d: eyes, fill: true }],
  },
  {
    id: "enamorada",
    label: "Enamorada",
    category: "caras",
    parts: [{ d: face + "M8 14.6q4 3.6 8 0" }, { d: heart(8.9, 10, 1.5) + heart(15.1, 10, 1.5), fill: true }],
  },
  {
    id: "triste",
    label: "Triste",
    category: "caras",
    parts: [{ d: face + "M8.5 16.6q3.5-3.2 7 0" }, { d: eyes + "M8.6 12.4q-.9 1.6 0 2.2q.9-.6 0-2.2Z", fill: true }],
  },
  {
    id: "llorando",
    label: "Llorando",
    category: "caras",
    parts: [
      { d: face + "M7.8 9.6q1.2 1 2.4 0M13.8 9.6q1.2 1 2.4 0M9 16.6q3-2.6 6 0" },
      { d: "M8.4 11.5q-1 1.8 0 2.4q1-.6 0-2.4ZM15.6 11.5q-1 1.8 0 2.4q1-.6 0-2.4Z", fill: true },
    ],
  },
  {
    id: "guino",
    label: "Guiño",
    category: "caras",
    parts: [{ d: face + "M7.8 10.2q1.2-1 2.4 0M8 14q4 4 8 0" }, { d: circle(15, 10, 1.1), fill: true }],
  },
  {
    id: "enojada",
    label: "Enojada",
    category: "caras",
    parts: [{ d: face + "M7.4 7.8l3 1.5M16.6 7.8l-3 1.5M9 16.4q3-2 6 0" }, { d: circle(9, 11, 1.1) + circle(15, 11, 1.1), fill: true }],
  },
  {
    id: "facha",
    label: "Facha",
    category: "caras",
    parts: [
      { d: face + "M11 9.8h2M9.5 16q2.5 1.4 5-.6" },
      {
        d: "M5.6 9h5.4v2.4a2.2 2.2 0 0 1-2.2 2.2H7.8a2.2 2.2 0 0 1-2.2-2.2ZM13 9h5.4v2.4a2.2 2.2 0 0 1-2.2 2.2h-1a2.2 2.2 0 0 1-2.2-2.2Z",
        fill: true,
      },
    ],
  },
  {
    id: "muerta",
    label: "Fuera",
    category: "caras",
    parts: [{ d: face + "M7.8 8.8l2.4 2.4M10.2 8.8l-2.4 2.4M13.8 8.8l2.4 2.4M16.2 8.8l-2.4 2.4M9 16h6" }],
  },
  {
    id: "sorpresa",
    label: "Sorpresa",
    category: "caras",
    parts: [{ d: face + circle(12, 15.4, 1.9) }, { d: eyes, fill: true }],
  },
  {
    id: "muteada",
    label: "Muteada",
    category: "caras",
    parts: [{ d: face + "M7.6 13.4l8.8 3.4M7.6 16.8l8.8-3.4" }, { d: eyes, fill: true }],
  },
  {
    id: "lengua",
    label: "Lengua",
    category: "caras",
    parts: [{ d: face + "M8 13.6h8M10.4 13.6v2.2a1.6 1.6 0 0 0 3.2 0v-2.2" }, { d: eyes, fill: true }],
  },
  {
    id: "diablito",
    label: "Diablito",
    category: "caras",
    parts: [
      { d: circle(12, 13.2, 8) + "M6.2 8 5 3l4.4 3M17.8 8 19 3l-4.4 3M8.4 16q3.6 2.6 7.2 0" },
      { d: "M8 10.6l2.6.9-1.3 1.2ZM16 10.6l-2.6.9 1.3 1.2Z", fill: true },
    ],
  },
  {
    id: "angel",
    label: "Ángel",
    category: "caras",
    parts: [{ d: ell(12, 3.3, 4.2, 1.2) + circle(12, 13.4, 7.6) + "M8.4 12q1.2 1 2.4 0M13.2 12q1.2 1 2.4 0M9.4 16q2.6 2 5.2 0" }],
  },
  {
    id: "alien",
    label: "Alien",
    category: "caras",
    parts: [
      { d: "M12 3c-4.5 0-7.5 3-7.5 7 0 5 4.5 10.5 7.5 10.5s7.5-5.5 7.5-10.5c0-4-3-7-7.5-7ZM10.6 17h2.8" },
      { d: "M6.8 11.2c1.6-.6 3.6.4 3.8 2.4-1.7.6-3.6-.4-3.8-2.4ZM17.2 11.2c-1.6-.6-3.6.4-3.8 2.4 1.7.6 3.6-.4 3.8-2.4Z", fill: true },
    ],
  },
  {
    id: "robot",
    label: "Robot",
    category: "caras",
    parts: [
      { d: rect(5, 7, 14, 12) + "M12 7V4.2M9 16h6M3.5 11v4M20.5 11v4" },
      { d: circle(12, 3.3, 1) + rect(8, 10.5, 2.5, 2.5) + rect(13.5, 10.5, 2.5, 2.5), fill: true },
    ],
  },
  {
    id: "calavera",
    label: "Calavera",
    category: "caras",
    parts: [
      { d: "M12 3a8 8 0 0 0-8 8c0 2.6 1.2 4.6 3 5.8V20.5h10v-3.7c1.8-1.2 3-3.2 3-5.8a8 8 0 0 0-8-8ZM10 20.5v-2.2M14 20.5v-2.2" },
      { d: circle(9, 11.6, 1.8) + circle(15, 11.6, 1.8) + "M12 14l-1 2h2Z", fill: true },
    ],
  },

  // ───────── Símbolos ─────────
  { id: "estrella", label: "Estrella", category: "simbolos", parts: [{ d: star(12, 12.4, 9, 3.8) }] },
  { id: "corazon", label: "Corazón", category: "simbolos", parts: [{ d: heart(12, 13, 7) }] },
  { id: "roto", label: "Corazón roto", category: "simbolos", parts: [{ d: heart(12, 13, 7) + "M12 10.2l-1.8 3 2.8 2.2-2.2 3.2" }] },
  { id: "rayo", label: "Rayo", category: "simbolos", parts: [{ d: "M13.5 2.5 4.5 14h7l-1 7.5 9-11.5h-7Z" }] },
  { id: "corona", label: "Corona", category: "simbolos", parts: [{ d: "M3.5 18.5h17M4.5 16 3.5 7.5l5 4 3.5-6.5 3.5 6.5 5-4-1 8.5Z" }] },
  { id: "diamante", label: "Diamante", category: "simbolos", parts: [{ d: "M6.5 4h11l4 5-9.5 11L2.5 9ZM2.5 9h19M9.5 4 8 9l4 11 4-11-1.5-5" }] },
  {
    id: "ojo",
    label: "Ojo",
    category: "simbolos",
    parts: [{ d: "M2.5 12s3.5-6.5 9.5-6.5 9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12Z" }, { d: circle(12, 12, 2.8), fill: true }],
  },
  {
    id: "piramide",
    label: "Pirámide",
    category: "simbolos",
    parts: [{ d: "M12 2.5 21.5 19.5h-19ZM7.6 14.4s1.9-2.9 4.4-2.9 4.4 2.9 4.4 2.9-1.9 2.9-4.4 2.9-4.4-2.9-4.4-2.9Z" }, { d: circle(12, 14.4, 1.2), fill: true }],
  },
  { id: "prohibido", label: "Prohibido", category: "simbolos", parts: [{ d: face + "M5.6 5.6l12.8 12.8" }] },
  { id: "paz", label: "Paz", category: "simbolos", parts: [{ d: face + "M12 3v18M12 12l-6.4 6.4M12 12l6.4 6.4" }] },
  {
    id: "yinyang",
    label: "Yin yang",
    category: "simbolos",
    parts: [
      { d: face },
      { d: "M12 3a9 9 0 0 1 0 18a4.5 4.5 0 0 1 0-9a4.5 4.5 0 0 0 0-9Z" + circle(12, 16.5, 1.3), fill: true, evenodd: true },
      { d: circle(12, 7.5, 1.3), fill: true },
    ],
  },
  { id: "anarquia", label: "Anarquía", category: "simbolos", parts: [{ d: face + "M6.6 19.2 12 4l5.4 15.2M4.2 14h15.6" }] },
  { id: "infinito", label: "Infinito", category: "simbolos", parts: [{ d: "M12 12C10 9 4 8 4 12S10 15 12 12C14 9 20 8 20 12S14 15 12 12Z" }] },
  { id: "rec", label: "Rec", category: "simbolos", parts: [{ d: face }, { d: circle(12, 12, 4.6), fill: true }] },
  { id: "play", label: "Play", category: "simbolos", parts: [{ d: face }, { d: "M10 8.2v7.6l6-3.8Z", fill: true }] },
  { id: "flecha", label: "Flecha", category: "simbolos", parts: [{ d: "M5 19 19 5M9 5h10v10" }] },
  { id: "hashtag", label: "Numeral", category: "simbolos", parts: [{ d: "M10 3.5 8 20.5M16 3.5l-2 17M4.5 9h16M3.5 15h16" }] },
  { id: "candado", label: "Candado", category: "simbolos", parts: [{ d: rect(5.5, 11, 13, 10) + "M8.5 11V7.5a3.5 3.5 0 0 1 7 0V11M12 14.8v2.6" }] },
  { id: "cruz", label: "Cruz", category: "simbolos", parts: [{ d: "M12 2.5v19M6.5 8h11" }] },
  {
    id: "ancla",
    label: "Ancla",
    category: "simbolos",
    parts: [{ d: circle(12, 4.6, 1.8) + "M12 6.4V21M8 10h8M4.5 13.5a7.5 7.5 0 0 0 15 0M4.5 13.5l-1.2 1.6M4.5 13.5l1.8.8M19.5 13.5l1.2 1.6M19.5 13.5l-1.8.8" }],
  },
  { id: "escudo", label: "Escudo", category: "simbolos", parts: [{ d: "M12 2.8 19.5 5.5v6c0 4.8-3.2 8.2-7.5 9.7-4.3-1.5-7.5-4.9-7.5-9.7v-6Z" }] },
  { id: "sello", label: "Sello", category: "simbolos", parts: [{ d: star(12, 12, 9.5, 8, 14) + circle(12, 12, 5.5) }] },

  // ───────── Calle / lujo ─────────
  { id: "cadena", label: "Cadena", category: "calle", parts: [{ d: ell(5.6, 12, 4.1, 3) + ell(12, 12, 2.5, 4.6) + ell(18.4, 12, 4.1, 3) }] },
  {
    id: "plata",
    label: "Plata",
    category: "calle",
    parts: [{ d: "M12 3v18M16.4 7.6c-.6-1.5-2.3-2.6-4.4-2.6-2.6 0-4.4 1.4-4.4 3.3 0 4.7 8.9 2.5 8.9 7.2 0 2-1.9 3.5-4.5 3.5-2.3 0-4.1-1.1-4.7-2.8" }],
  },
  {
    id: "billetes",
    label: "Billetes",
    category: "calle",
    parts: [{ d: "M2.5 7h19v10h-19ZM5.5 7a3 3 0 0 1-3 3M18.5 7a3 3 0 0 0 3 3M5.5 17a3 3 0 0 0-3-3M18.5 17a3 3 0 0 1 3-3" + circle(12, 12, 2.4) }],
  },
  {
    id: "bolsa",
    label: "Bolsa",
    category: "calle",
    parts: [{ d: "M9 6h6l-1.6-3h-2.8ZM9.6 6C5.6 9 4 12.6 4 16a5 5 0 0 0 5 5h6a5 5 0 0 0 5-5c0-3.4-1.6-7-5.6-10M13.6 11.6c-.3-.7-1-1.1-1.8-1.1-1 0-1.8.6-1.8 1.4 0 1.9 3.8 1 3.8 2.9 0 .8-.8 1.5-1.9 1.5-.9 0-1.6-.5-1.9-1.2M12 9.6v8" }],
  },
  {
    id: "auto",
    label: "Auto",
    category: "calle",
    parts: [
      {
        d:
          "M2.5 15.5H3.6M7.6 15.5h8.6M20.2 15.5h1.3v-2c0-.7-.5-1.3-1.2-1.4l-3.4-.6-3-2.4c-.5-.4-1.1-.6-1.7-.6H8.7" +
          "c-.7 0-1.4.3-1.9.8L4.6 11.4l-1.3.4c-.5.2-.8.6-.8 1.1v2.6M7.2 11.4h10" +
          circle(5.6, 15.5, 2) +
          circle(18.2, 15.5, 2),
      },
    ],
  },
  {
    id: "fuego",
    label: "Fuego",
    category: "calle",
    parts: [{ d: "M12 21.5c4.2 0 7-2.7 7-6.4 0-3.9-2.6-6.3-4.3-9.6-.6 2-1.6 3.3-2.8 3.9C12.3 6.6 10.8 4 8.4 2.5c.4 4-3.4 6.5-3.4 12.6 0 3.7 2.8 6.4 7 6.4Z" }],
  },
  { id: "reloj", label: "Reloj", category: "calle", parts: [{ d: circle(12, 12, 5) + "M9 7.6V3h6v4.6M9 16.4V21h6v-4.6M12 9.8V12l1.6 1.2" }] },
  { id: "anillo", label: "Anillo", category: "calle", parts: [{ d: circle(12, 15, 6) + "M9.6 9.4 8 6.8l2-2.3h4l2 2.3-1.6 2.6M8 6.8h8" }] },
  {
    id: "dado",
    label: "Dado",
    category: "calle",
    parts: [{ d: rect(4.5, 4.5, 15, 15) }, { d: circle(8.2, 8.2, 1.3) + circle(15.8, 8.2, 1.3) + circle(12, 12, 1.3) + circle(8.2, 15.8, 1.3) + circle(15.8, 15.8, 1.3), fill: true }],
  },
  {
    id: "bola8",
    label: "Bola 8",
    category: "calle",
    parts: [{ d: face + circle(12, 10.6, 3.9) + circle(12, 9.3, 1.1) + circle(12, 12, 1.4) }],
  },
  {
    id: "naipe",
    label: "As",
    category: "calle",
    parts: [
      { d: rect(5.5, 2.5, 13, 19) },
      { d: "M12 7c-1.5 2-4 3.2-4 5.4a2 2 0 0 0 3.4 1.4l-.9 2.7h3l-.9-2.7a2 2 0 0 0 3.4-1.4c0-2.2-2.5-3.4-4-5.4Z", fill: true },
    ],
  },
  { id: "aerosol", label: "Aerosol", category: "calle", parts: [{ d: rect(7, 8, 8, 13) + "M8.5 8V5.5h5V8M10 5.5V3.5h2v2M7 12h8" }, { d: circle(18, 3.6, 0.8) + circle(20, 5.6, 0.8) + circle(17.6, 6.8, 0.8) + circle(20.4, 2.4, 0.6), fill: true }] },
  { id: "gorra", label: "Gorra", category: "calle", parts: [{ d: "M4.5 15.5a7.5 7.5 0 0 1 15 0ZM19.5 15.5h2.5c0 1.5-1 2.2-2.6 2.2H9.5M12 8v7.5" }, { d: circle(12, 7.6, 0.8), fill: true }] },
  { id: "zapatilla", label: "Zapatilla", category: "calle", parts: [{ d: "M2.5 18V11l3-.5 2.5 2.5 3-.5 2 1.5 5.5 1.5c1.3.4 3 1.4 3 3v.5ZM2.5 18h19M8.2 12.6l1-1.6M10.8 12.2l1-1.6" }] },
  { id: "celu", label: "Celu", category: "calle", parts: [{ d: rect(7, 2.5, 10, 19) + "M10.5 5h3" }, { d: circle(12, 18.8, 0.8), fill: true }] },
  { id: "trofeo", label: "Trofeo", category: "calle", parts: [{ d: "M7 3.5h10v5a5 5 0 0 1-10 0ZM7 5H4.5v1.5a3 3 0 0 0 3 3M17 5h2.5v1.5a3 3 0 0 1-3 3M12 13.5V17M9.5 17h5v3.5h-5Z" }] },

  // ───────── Naturaleza / noche ─────────
  { id: "luna", label: "Luna", category: "naturaleza", parts: [{ d: "M19.5 14.6A8 8 0 1 1 9.4 4.5a6.4 6.4 0 0 0 10.1 10.1Z" }] },
  { id: "sol", label: "Sol", category: "naturaleza", parts: [{ d: circle(12, 12, 4.5) + rays(8, 12, 12, 7, 9.8) }] },
  { id: "fugaz", label: "Estrella fugaz", category: "naturaleza", parts: [{ d: star(16, 8, 4.8, 2) + "M3 21l7.5-7.5M3.5 16l5-5M8 21.5l5-5" }] },
  { id: "nube", label: "Nube", category: "naturaleza", parts: [{ d: "M7 18.5a4.5 4.5 0 0 1-.6-9 5.5 5.5 0 0 1 10.6 1.2 3.9 3.9 0 0 1 .5 7.8Z" }] },
  { id: "lluvia", label: "Lluvia", category: "naturaleza", parts: [{ d: "M7 14.5a4.2 4.2 0 0 1-.6-8.4 5.2 5.2 0 0 1 10 1.1 3.7 3.7 0 0 1 .6 7.3ZM8 17l-1 3M12 17l-1 3M16 17l-1 3" }] },
  { id: "gota", label: "Gota", category: "naturaleza", parts: [{ d: "M12 2.8S5.5 10 5.5 14.5a6.5 6.5 0 0 0 13 0C18.5 10 12 2.8 12 2.8Z" }] },
  { id: "ola", label: "Ola", category: "naturaleza", parts: [{ d: "M2.5 14.5c2.5 0 3.2-5 6.5-5 2.4 0 3.2 2.7 1.6 3.8 2.8.6 3.8-1.6 5.6-1.6 2 0 2.8 1.8 5.3 1.8M2.5 19c2 0 3-1.5 4.75-1.5S10 19 12 19s3-1.5 4.75-1.5S19.5 19 21.5 19" }] },
  { id: "montana", label: "Montaña", category: "naturaleza", parts: [{ d: "M2.5 19.5 9 8l3.5 6 2.5-3.5 6.5 9ZM7.2 11.2l1.8 1.3 1.4-1.6" }] },
  {
    id: "rosa",
    label: "Rosa",
    category: "naturaleza",
    parts: [{ d: "M12 13c-3 0-5-2-5-5 1.5.5 2.5.3 3.5-.7C11.3 6.5 12 6 12 6s.7.5 1.5 1.3c1 1 2 1.2 3.5.7 0 3-2 5-5 5ZM12 13v8.5M12 17.5c1.5-2 3.5-2.2 4.5-1.8-.6 1.6-2.6 2.6-4.5 1.8Z" }],
  },
  { id: "hoja", label: "Hoja", category: "naturaleza", parts: [{ d: "M5 19C5 10 10 5 19.5 4.5 19 14 14 19 5 19ZM5 19l9-9" }] },
  {
    id: "mariposa",
    label: "Mariposa",
    category: "naturaleza",
    parts: [{ d: "M12 9c-1.5-3-5.5-5-7.5-4S3.5 10.5 6 12c-2.5 1.5-2 5.5 0 6s4.5-1.5 6-4c1.5 2.5 4 4.5 6 4s2.5-4.5 0-6c2.5-1.5 3.5-6 1.5-7s-6 1-7.5 4ZM12 8v10M12 8l-1.6-3M12 8l1.6-3" }],
  },
  { id: "telarana", label: "Telaraña", category: "naturaleza", parts: [{ d: rays(8, 12, 12, 0, 10) + polygon(8, 12, 12, 3.2, -90) + polygon(8, 12, 12, 6.2, -90) + polygon(8, 12, 12, 9.2, -90) }] },
  { id: "planeta", label: "Planeta", category: "naturaleza", parts: [{ d: circle(12, 12, 5.4) + ellRot(12, 12, 10.2, 3, -20) }] },
  { id: "cactus", label: "Cactus", category: "naturaleza", parts: [{ d: "M10 21.5V5.5a2 2 0 0 1 4 0v16M10 14H7.5A2.5 2.5 0 0 1 5 11.5V9M14 12h2.5a2.5 2.5 0 0 0 2.5-2.5V7M6.5 21.5h11" }] },

  // ───────── Formas ─────────
  { id: "circulo", label: "Círculo", category: "formas", parts: [{ d: circle(12, 12, 8.5) }] },
  { id: "cuadrado", label: "Cuadrado", category: "formas", parts: [{ d: rect(4, 4, 16, 16) }] },
  { id: "triangulo", label: "Triángulo", category: "formas", parts: [{ d: "M12 3.5 21 19.5H3Z" }] },
  { id: "rombo", label: "Rombo", category: "formas", parts: [{ d: "M12 2.5 21.5 12 12 21.5 2.5 12Z" }] },
  { id: "hexagono", label: "Hexágono", category: "formas", parts: [{ d: polygon(6, 12, 12, 9) }] },
  { id: "anillos", label: "Anillos", category: "formas", parts: [{ d: circle(12, 12, 3) + circle(12, 12, 6) + circle(12, 12, 9) }] },
  { id: "mas", label: "Más", category: "formas", parts: [{ d: "M9.5 3h5v6.5H21v5h-6.5V21h-5v-6.5H3v-5h6.5Z" }] },
  { id: "asterisco", label: "Asterisco", category: "formas", parts: [{ d: "M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9" }] },
  { id: "estrella8", label: "Estrella 8", category: "formas", parts: [{ d: star(12, 12, 9.5, 4.2, 8) }] },
  { id: "espiral", label: "Espiral", category: "formas", parts: [{ d: spiral() }] },
  { id: "zigzag", label: "Zigzag", category: "formas", parts: [{ d: "M3 9l3-3 3 3 3-3 3 3 3-3 3 3M3 18l3-3 3 3 3-3 3 3 3-3 3 3" }] },
  { id: "arco", label: "Arco", category: "formas", parts: [{ d: "M3 17a9 9 0 0 1 18 0ZM7.5 17a4.5 4.5 0 0 1 9 0" }] },
  { id: "venn", label: "Círculos", category: "formas", parts: [{ d: circle(9, 12, 6) + circle(15, 12, 6) }] },
  { id: "cubo", label: "Cubo", category: "formas", parts: [{ d: "M12 3 20 7.5v9L12 21l-8-4.5v-9ZM12 12v9M12 12l8-4.5M12 12 4 7.5" }] },
  { id: "mancha", label: "Mancha", category: "formas", parts: [{ d: "M12 3c4 0 8.5 2.5 8.5 7s-2.5 4.5-2.5 7.5-3 4-6 4-5.5-1.5-6.5-4.5S3.5 12.5 3.5 10 7 3 12 3Z" }] },
  { id: "damero", label: "Damero", category: "formas", parts: [{ d: rect(4, 4, 16, 16) }, { d: checker(), fill: true }] },
  {
    id: "puntos",
    label: "Puntos",
    category: "formas",
    parts: [{ d: [6, 12, 18].flatMap((x) => [6, 12, 18].map((y) => circle(x, y, 1.7))).join(""), fill: true }],
  },
];

/* ───────── Íconos propios (pixel art 16 × 16, guardados en el navegador) ───────── */

export const PIXEL_GRID = 16;

export type CustomIcon = {
  id: string;
  label: string;
  /** 256 caracteres "0"/"1", fila por fila. */
  bits: string;
  created: number;
};

/** Pasa los píxeles a rectángulos (uno por tramo prendido de cada fila) en la grilla de 24. */
export function pixelsToPath(bits: string) {
  const cell = 20 / PIXEL_GRID;
  let d = "";
  for (let y = 0; y < PIXEL_GRID; y++) {
    let x = 0;
    while (x < PIXEL_GRID) {
      if (bits[y * PIXEL_GRID + x] !== "1") {
        x++;
        continue;
      }
      const start = x;
      while (x < PIXEL_GRID && bits[y * PIXEL_GRID + x] === "1") x++;
      // un pelito de solapamiento para que no queden rayitas entre filas
      d += rect(2 + start * cell, 2 + y * cell, (x - start) * cell + 0.02, cell + 0.02);
    }
  }
  return d;
}

export function customToCoverIcon(c: CustomIcon): CoverIcon {
  return {
    id: c.id,
    label: c.label,
    category: "mios",
    parts: [{ d: pixelsToPath(c.bits) || "M0 0", fill: true }],
  };
}

const STORE_KEY = "mute:iconos-propios:v1";
const MAX_CUSTOM = 40;

export function loadCustomIcons(): CustomIcon[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    const list = raw ? (JSON.parse(raw) as CustomIcon[]) : [];
    return Array.isArray(list)
      ? list.filter((c) => c && typeof c.bits === "string" && c.bits.length === PIXEL_GRID * PIXEL_GRID)
      : [];
  } catch {
    return [];
  }
}

/** Guarda (o reemplaza si ya existe ese id). Devuelve la lista nueva. */
export function saveCustomIcon(icon: CustomIcon): CustomIcon[] {
  const rest = loadCustomIcons().filter((c) => c.id !== icon.id);
  const list = [icon, ...rest].slice(0, MAX_CUSTOM);
  window.localStorage.setItem(STORE_KEY, JSON.stringify(list));
  return list;
}

export function deleteCustomIcon(id: string): CustomIcon[] {
  const list = loadCustomIcons().filter((c) => c.id !== id);
  window.localStorage.setItem(STORE_KEY, JSON.stringify(list));
  return list;
}

/** Colores de fondo y de ícono sugeridos (paleta de MUTE + algunos del under). */
export const COVER_COLORS = [
  { id: "carbon", hex: "#121212", label: "Carbón" },
  { id: "grafito", hex: "#1C1C1E", label: "Grafito" },
  { id: "naranja", hex: "#FF4D2D", label: "Naranja" },
  { id: "hueso", hex: "#F5F5F7", label: "Hueso" },
  { id: "papel", hex: "#E9E4D8", label: "Papel" },
  { id: "senal", hex: "#3DDC84", label: "Verde señal" },
  { id: "amarillo", hex: "#FFD60A", label: "Amarillo" },
  { id: "rojo", hex: "#D7263D", label: "Rojo" },
  { id: "bordo", hex: "#5A1420", label: "Bordó" },
  { id: "azul", hex: "#2D6BFF", label: "Azul" },
  { id: "marino", hex: "#14213D", label: "Azul noche" },
  { id: "oliva", hex: "#4B5320", label: "Oliva" },
  { id: "rosa", hex: "#FF8FAB", label: "Rosa" },
  { id: "cemento", hex: "#8A8A85", label: "Cemento" },
];

/** Color de ícono que se lee bien sobre un fondo (claro sobre oscuro y al revés). */
export function contrastOn(hex: string) {
  return luminance(hex) > 0.6 ? "#121212" : "#F5F5F7";
}

export function luminance(hex: string) {
  const n = parseInt(hex.replace("#", ""), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** Distancia simple entre dos colores (0 a ~1.7). */
export function colorDistance(a: string, b: string) {
  const pa = parseInt(a.replace("#", ""), 16);
  const pb = parseInt(b.replace("#", ""), 16);
  const d = [16, 8, 0].map((s) => (((pa >> s) & 255) - ((pb >> s) & 255)) / 255);
  return Math.hypot(...d);
}
