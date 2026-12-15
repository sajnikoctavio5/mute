"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { Ban, Crosshair, Dices, Loader2, Maximize2, Pencil, Plus, Shuffle, Undo2 } from "lucide-react";
import { toast } from "sonner";

import { IconEditor, IconGlyph } from "@/components/tracks/cover-icon-editor";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Slider } from "@/components/ui/slider";
import {
  COVER_COLORS,
  COVER_ICONS,
  ICON_CATEGORIES,
  colorDistance,
  contrastOn,
  customToCoverIcon,
  deleteCustomIcon,
  loadCustomIcons,
  luminance,
  saveCustomIcon,
  type CoverIcon,
  type CustomIcon,
  type IconCategory,
} from "@/lib/cover-icons";
import { cn } from "@/lib/utils";

/*
  Creador de portadas: el productor elige un ícono (o ninguno, o uno dibujado por él),
  los colores, cómo se acomoda, una textura y cómo va el texto.
  Se dibuja en un canvas de 1000 × 1000 y se sube como cualquier portada.
*/

type Layout = "centro" | "esquina" | "cortado" | "mosaico" | "fila" | "anillo" | "eco" | "espejo" | "diagonal" | "disperso";
type Corner = "ai" | "ad" | "bi" | "bd";
type Frame = "nada" | "circulo" | "cuadrado" | "sello";
type Effect = "nada" | "sombra" | "glitch" | "contorno";
type Texture =
  | "liso"
  | "grano"
  | "ruido"
  | "papel"
  | "vhs"
  | "lineas"
  | "diagonales"
  | "grilla"
  | "semitono"
  | "cuadros"
  | "ondas"
  | "vineta"
  | "marco";
type TextMode = "nada" | "titulo" | "datos";
type Font = "expandida" | "condensada" | "mono" | "simple";
type TextPos = "abajo" | "arriba" | "centro" | "abajoc" | "costado";
type TextStyle = "lleno" | "contorno" | "etiqueta" | "repetido";

export type Design = {
  icon: string | null; // null = sin ícono
  bg: string;
  fg: string | null; // null = automático (contraste con el fondo)
  stroke: number; // grosor del trazo, en la grilla de 24
  layout: Layout;
  corner: Corner;
  size: number; // 0.2 a 0.9 del ancho
  rotate: number; // grados
  count: number; // para mosaico, fila, anillo, eco, diagonal, disperso
  dx: number; // desplazamiento, sobre 1000
  dy: number;
  frame: Frame;
  effect: Effect;
  seed: number;
  texture: Texture;
  intensity: number; // 0.3 a 2
  text: TextMode;
  extra: string;
  font: Font;
  textPos: TextPos;
  textStyle: TextStyle;
  upper: boolean;
  textColor: string | null; // null = igual al ícono
  textSize: number; // 0.6 a 1.5
};

const SIZE = 1000;
const PAD = SIZE * 0.07;
const STORE_KEY = "mute:portada:ultima:v2";

const DEFAULT: Design = {
  icon: "cadena",
  bg: "#FF4D2D",
  fg: null,
  stroke: 1.6,
  layout: "centro",
  corner: "ai",
  size: 0.55,
  rotate: 0,
  count: 5,
  dx: 0,
  dy: 0,
  frame: "nada",
  effect: "nada",
  seed: 7,
  texture: "grano",
  intensity: 1,
  text: "titulo",
  extra: "",
  font: "expandida",
  textPos: "abajo",
  textStyle: "lleno",
  upper: true,
  textColor: null,
  textSize: 1,
};

const LAYOUTS: { id: Layout; label: string }[] = [
  { id: "centro", label: "Centro" },
  { id: "esquina", label: "Esquina" },
  { id: "cortado", label: "Gigante cortado" },
  { id: "mosaico", label: "Mosaico" },
  { id: "fila", label: "Fila" },
  { id: "anillo", label: "Anillo" },
  { id: "eco", label: "Eco" },
  { id: "espejo", label: "Espejo" },
  { id: "diagonal", label: "Diagonal" },
  { id: "disperso", label: "Disperso" },
];
const USES_COUNT: Layout[] = ["mosaico", "fila", "anillo", "eco", "diagonal", "disperso"];
const USES_CORNER: Layout[] = ["esquina", "cortado"];
const CORNERS: { id: Corner; label: string }[] = [
  { id: "ai", label: "Arriba izq." },
  { id: "ad", label: "Arriba der." },
  { id: "bi", label: "Abajo izq." },
  { id: "bd", label: "Abajo der." },
];
const FRAMES: { id: Frame; label: string }[] = [
  { id: "nada", label: "Sin marco" },
  { id: "circulo", label: "Círculo" },
  { id: "cuadrado", label: "Cuadrado" },
  { id: "sello", label: "Sello lleno" },
];
const EFFECTS: { id: Effect; label: string }[] = [
  { id: "nada", label: "Limpio" },
  { id: "sombra", label: "Sombra dura" },
  { id: "glitch", label: "Glitch" },
  { id: "contorno", label: "Contorno" },
];
const STROKES: { id: string; label: string; value: number }[] = [
  { id: "fino", label: "Fino", value: 1.1 },
  { id: "medio", label: "Medio", value: 1.6 },
  { id: "grueso", label: "Grueso", value: 2.4 },
];
const TEXTURES: { id: Texture; label: string }[] = [
  { id: "liso", label: "Liso" },
  { id: "grano", label: "Grano" },
  { id: "ruido", label: "Ruido" },
  { id: "papel", label: "Fotocopia" },
  { id: "vhs", label: "VHS" },
  { id: "lineas", label: "Líneas" },
  { id: "diagonales", label: "Diagonales" },
  { id: "grilla", label: "Grilla" },
  { id: "semitono", label: "Semitono" },
  { id: "cuadros", label: "Cuadros" },
  { id: "ondas", label: "Ondas" },
  { id: "vineta", label: "Viñeta" },
  { id: "marco", label: "Marco" },
];
const OVER_TEXTURES: Texture[] = ["grano", "ruido", "papel", "vhs", "vineta"];
const TEXTS: { id: TextMode; label: string }[] = [
  { id: "nada", label: "Sin texto" },
  { id: "titulo", label: "Título" },
  { id: "datos", label: "Título y datos" },
];
const FONTS: { id: Font; label: string }[] = [
  { id: "expandida", label: "Expandida" },
  { id: "condensada", label: "Condensada" },
  { id: "mono", label: "Mono" },
  { id: "simple", label: "Simple" },
];
const TEXT_POS: { id: TextPos; label: string }[] = [
  { id: "abajo", label: "Abajo" },
  { id: "arriba", label: "Arriba" },
  { id: "centro", label: "Centro" },
  { id: "abajoc", label: "Abajo al medio" },
  { id: "costado", label: "Al costado" },
];
const TEXT_STYLES: { id: TextStyle; label: string }[] = [
  { id: "lleno", label: "Lleno" },
  { id: "contorno", label: "Contorno" },
  { id: "etiqueta", label: "Etiqueta" },
  { id: "repetido", label: "Repetido" },
];

type Tab = "icono" | "acomodo" | "fondo" | "texto";
const TABS: { id: Tab; label: string }[] = [
  { id: "icono", label: "Ícono" },
  { id: "acomodo", label: "Acomodo" },
  { id: "fondo", label: "Fondo" },
  { id: "texto", label: "Texto" },
];

function pick<T>(list: readonly T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomDesign(prev: Design, iconIds: string[]): Design {
  const bg = pick(COVER_COLORS).hex;
  const fgOptions = COVER_COLORS.filter((c) => colorDistance(c.hex, bg) > 0.55);
  const layout = pick(LAYOUTS).id;
  const textPos = pick(["abajo", "abajo", "arriba", "abajoc", "costado", "centro"] as TextPos[]);
  // la esquina del ícono, lejos del texto
  const corner: Corner = textPos === "arriba" ? pick(["bi", "bd"] as Corner[]) : textPos === "costado" ? pick(["ad", "bd"] as Corner[]) : pick(["ai", "ad"] as Corner[]);
  return {
    ...prev,
    icon: Math.random() < 0.08 ? null : pick(iconIds),
    bg,
    fg: Math.random() < 0.45 ? null : pick(fgOptions).hex,
    stroke: pick(STROKES).value,
    layout,
    corner,
    size: 0.4 + Math.random() * 0.3,
    rotate: Math.random() < 0.7 ? 0 : pick([-45, -15, 15, 45, 90, 180]),
    count: 3 + Math.floor(Math.random() * 5),
    dx: 0,
    dy: 0,
    frame: Math.random() < 0.75 ? "nada" : pick(FRAMES).id,
    effect: Math.random() < 0.65 ? "nada" : pick(EFFECTS).id,
    seed: Math.floor(Math.random() * 100000) + 1,
    texture: pick(TEXTURES).id,
    intensity: 0.7 + Math.random() * 0.7,
    font: pick(FONTS).id,
    textPos,
    textStyle: pick(["lleno", "lleno", "lleno", "contorno", "etiqueta", "repetido"] as TextStyle[]),
    upper: Math.random() < 0.8,
    textColor: null,
    textSize: 0.85 + Math.random() * 0.3,
    // lo que dice el texto lo decide la persona: no se toca
    text: prev.text,
    extra: prev.extra,
  };
}

/** Número pseudoaleatorio estable (la textura no "baila" al cambiar otra cosa). */
function seeded(seed: number) {
  let s = Math.max(1, Math.floor(seed)) % 2147483647;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function cssFont(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

type Ctx = CanvasRenderingContext2D & { fontStretch?: CanvasFontStretch };

/** Pone la fuente; el ancho (expandida/condensada) donde el navegador lo soporte. */
function setFont(g: Ctx, font: Font, size: number) {
  const display = cssFont("--font-archivo", "Arial Black");
  const spec: Record<Font, [string, string, string]> = {
    expandida: ["900", display, "expanded"],
    condensada: ["800", display, "extra-condensed"],
    mono: ["700", cssFont("--font-jetbrains-mono", "monospace"), "normal"],
    simple: ["600", cssFont("--font-instrument-sans", "sans-serif"), "normal"],
  };
  const [weight, family, stretch] = spec[font];
  g.font = `${weight} ${size}px ${family}`;
  if (typeof g.fontStretch === "string") g.fontStretch = stretch as CanvasFontStretch;
  else if (stretch !== "normal") g.font = `${weight} ${stretch} ${size}px ${family}`;
}

/** Colores de apoyo (sombra, glitch) que se distingan del fondo y del ícono. */
function accents(bg: string, fg: string) {
  const list = ["#FF4D2D", "#121212", "#F5F5F7", "#2D6BFF", "#3DDC84", "#FFD60A"];
  const ok = list.filter((c) => colorDistance(c, bg) > 0.5 && colorDistance(c, fg) > 0.5);
  return [ok[0] ?? contrastOn(fg), ok[1] ?? ok[0] ?? contrastOn(bg)];
}

/** Dibuja el ícono en su grilla de 24, centrado en el origen y escalado a `size`. */
function glyph(g: CanvasRenderingContext2D, icon: CoverIcon, size: number, color: string, lw: number, extra = 0) {
  const s = size / 24;
  g.save();
  g.scale(s, s);
  g.translate(-12, -12);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const part of icon.parts) {
    const path = new Path2D(part.d);
    if (part.fill) {
      g.fill(path, part.evenodd ? "evenodd" : "nonzero");
      if (extra > 0) {
        g.lineWidth = extra;
        g.stroke(path);
      }
    } else {
      g.lineWidth = lw + extra;
      g.stroke(path);
    }
  }
  g.restore();
}

function drawIconAt(
  g: CanvasRenderingContext2D,
  icon: CoverIcon,
  d: Design,
  fg: string,
  cx: number,
  cy: number,
  size: number,
  rotDeg = d.rotate,
  opts: { mirror?: boolean; alpha?: number } = {},
) {
  g.save();
  g.translate(cx, cy);
  g.rotate((rotDeg * Math.PI) / 180);
  if (opts.mirror) g.scale(-1, 1);
  g.globalAlpha *= opts.alpha ?? 1;

  let color = fg;
  let inner = size;
  if (d.frame !== "nada") {
    inner = size * 0.6;
    const r = size / 2;
    g.lineWidth = (size / 24) * d.stroke * 0.9;
    g.strokeStyle = fg;
    g.fillStyle = fg;
    if (d.frame === "circulo") {
      g.beginPath();
      g.arc(0, 0, r * 0.95, 0, Math.PI * 2);
      g.stroke();
    } else if (d.frame === "cuadrado") {
      g.strokeRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.8);
    } else {
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.fill();
      color = d.bg;
    }
  }

  const [a1, a2] = accents(d.bg, color);
  if (d.effect === "sombra") {
    g.save();
    g.translate(inner * 0.07, inner * 0.07);
    glyph(g, icon, inner, a1, d.stroke);
    g.restore();
  } else if (d.effect === "glitch") {
    const off = inner * 0.045;
    g.save();
    g.globalAlpha *= 0.9;
    g.translate(-off, 0);
    glyph(g, icon, inner, a1, d.stroke);
    g.translate(off * 2, off * 0.4);
    glyph(g, icon, inner, a2, d.stroke);
    g.restore();
  } else if (d.effect === "contorno") {
    glyph(g, icon, inner, a1, d.stroke, 2.6);
  }
  glyph(g, icon, inner, color, d.stroke);
  g.restore();
}

function drawTexture(g: CanvasRenderingContext2D, d: Design) {
  const k = d.intensity;
  const dark = luminance(d.bg) > 0.6;
  const tone = dark ? "0,0,0" : "255,255,255";
  const a = (x: number) => Math.min(1, x * k);
  const r = seeded(d.seed + 11);
  switch (d.texture) {
    case "grano":
      for (let i = 0; i < 9000; i++) {
        g.fillStyle = `rgba(${r() > 0.5 ? tone : "0,0,0"},${a(0.05 + r() * 0.07)})`;
        g.fillRect(r() * SIZE, r() * SIZE, 2, 2);
      }
      break;
    case "ruido":
      for (let i = 0; i < 3200; i++) {
        const s = 3 + r() * 4;
        g.fillStyle = `rgba(${r() > 0.5 ? "255,255,255" : "0,0,0"},${a(0.06 + r() * 0.08)})`;
        g.fillRect(r() * SIZE, r() * SIZE, s, s);
      }
      break;
    case "papel":
      for (let i = 0; i < 34; i++) {
        g.fillStyle = `rgba(0,0,0,${a(0.025 + r() * 0.03)})`;
        g.beginPath();
        g.arc(r() * SIZE, r() * SIZE, 40 + r() * 160, 0, Math.PI * 2);
        g.fill();
      }
      g.strokeStyle = `rgba(0,0,0,${a(0.18)})`;
      g.lineWidth = 1.5;
      for (let i = 0; i < 14; i++) {
        const x = r() * SIZE;
        const y = r() * SIZE;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (r() - 0.5) * 220, y + (r() - 0.5) * 40);
        g.stroke();
      }
      for (let i = 0; i < 5000; i++) {
        g.fillStyle = `rgba(0,0,0,${a(0.08 + r() * 0.1)})`;
        g.fillRect(r() * SIZE, r() * SIZE, 1.6, 1.6);
      }
      break;
    case "vhs":
      g.fillStyle = `rgba(0,0,0,${a(0.12)})`;
      for (let y = 0; y < SIZE; y += 6) g.fillRect(0, y, SIZE, 2);
      for (let i = 0; i < 4; i++) {
        const y = r() * SIZE;
        const h = 6 + r() * 26;
        g.fillStyle = `rgba(${tone},${a(0.08)})`;
        g.fillRect(0, y, SIZE, h);
        g.fillStyle = `rgba(255,77,45,${a(0.06)})`;
        g.fillRect(r() * 30, y + h, SIZE, 3);
      }
      break;
    case "lineas":
      g.fillStyle = `rgba(${tone},${a(0.07)})`;
      for (let y = 0; y < SIZE; y += 14) g.fillRect(0, y, SIZE, 3);
      break;
    case "diagonales":
      g.strokeStyle = `rgba(${tone},${a(0.08)})`;
      g.lineWidth = 4;
      for (let x = -SIZE; x < SIZE * 2; x += 26) {
        g.beginPath();
        g.moveTo(x, 0);
        g.lineTo(x + SIZE, SIZE);
        g.stroke();
      }
      break;
    case "grilla":
      g.fillStyle = `rgba(${tone},${a(0.08)})`;
      for (let x = 0; x < SIZE; x += 62.5) g.fillRect(x, 0, 2, SIZE);
      for (let y = 0; y < SIZE; y += 62.5) g.fillRect(0, y, SIZE, 2);
      break;
    case "semitono":
      g.fillStyle = `rgba(${tone},${a(0.13)})`;
      for (let y = 12; y < SIZE; y += 24)
        for (let x = (y / 24) % 2 ? 24 : 12; x < SIZE; x += 24) {
          const rad = 0.6 + (y / SIZE) * 7;
          g.beginPath();
          g.arc(x, y, rad, 0, Math.PI * 2);
          g.fill();
        }
      break;
    case "cuadros":
      g.fillStyle = `rgba(${tone},${a(0.06)})`;
      for (let i = 0; i < 8; i++)
        for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) g.fillRect(i * 125, j * 125, 125, 125);
      break;
    case "ondas":
      g.strokeStyle = `rgba(${tone},${a(0.08)})`;
      g.lineWidth = 3;
      for (let rad = 30; rad < SIZE * 0.75; rad += 38) {
        g.beginPath();
        g.arc(SIZE / 2, SIZE / 2, rad, 0, Math.PI * 2);
        g.stroke();
      }
      break;
    case "vineta": {
      const grad = g.createRadialGradient(SIZE / 2, SIZE / 2, SIZE * 0.3, SIZE / 2, SIZE / 2, SIZE * 0.75);
      grad.addColorStop(0, "rgba(0,0,0,0)");
      grad.addColorStop(1, `rgba(0,0,0,${a(0.5)})`);
      g.fillStyle = grad;
      g.fillRect(0, 0, SIZE, SIZE);
      break;
    }
    case "marco": {
      const m = PAD * 0.45;
      g.strokeStyle = `rgba(${dark ? "0,0,0" : "245,245,247"},${a(0.55)})`;
      g.lineWidth = 4;
      g.strokeRect(m, m, SIZE - m * 2, SIZE - m * 2);
      // marcas de corte, como en una prueba de imprenta
      const t = 18;
      g.beginPath();
      for (const [x, y] of [
        [m, m],
        [SIZE - m, m],
        [m, SIZE - m],
        [SIZE - m, SIZE - m],
      ]) {
        g.moveTo(x - t * (x < SIZE / 2 ? 1 : -1) * 1.6, y);
        g.lineTo(x - t * (x < SIZE / 2 ? 1 : -1) * 0.4, y);
        g.moveTo(x, y - t * (y < SIZE / 2 ? 1 : -1) * 1.6);
        g.lineTo(x, y - t * (y < SIZE / 2 ? 1 : -1) * 0.4);
      }
      g.stroke();
      break;
    }
    default:
      break;
  }
}

/** Parte el título en renglones que entren en `width`. */
function wrap(g: CanvasRenderingContext2D, text: string, width: number) {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (g.measureText(test).width > width && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

type TextBlock = { lines: string[]; fs: number; smalls: string[]; smallFs: number; height: number; width: number };

function measureText(g: Ctx, d: Design, title: string, smalls: string[], roomy: boolean): TextBlock {
  const maxW = SIZE - PAD * 2;
  const maxLines = roomy ? 4 : d.textPos === "centro" ? 3 : 2;
  let fs = Math.round((roomy ? 116 : 84) * d.textSize);
  let lines: string[] = [];
  for (; fs >= 28; fs -= 4) {
    setFont(g, d.font, fs);
    lines = title ? wrap(g, title, maxW) : [];
    if (lines.length <= maxLines && lines.every((l) => g.measureText(l).width <= maxW)) break;
  }
  lines = lines.slice(0, maxLines);
  setFont(g, d.font, fs);
  let width = Math.max(0, ...lines.map((l) => g.measureText(l).width));
  const smallFs = Math.round(Math.max(22, Math.min(36, 30 * d.textSize)));
  const mono = cssFont("--font-jetbrains-mono", "monospace");
  g.font = `500 ${smallFs}px ${mono}`;
  if (typeof g.fontStretch === "string") g.fontStretch = "normal";
  width = Math.max(width, ...smalls.map((s) => g.measureText(s).width));
  const titleH = lines.length ? fs * 0.78 + (lines.length - 1) * fs * 0.98 : 0;
  const height = titleH + smalls.length * smallFs * 1.5 + (lines.length && smalls.length ? smallFs * 0.2 : 0);
  return { lines, fs, smalls, smallFs, height, width };
}

function drawTextBlock(g: Ctx, d: Design, b: TextBlock, color: string, bandBehind: boolean) {
  g.save();
  const vertical = d.textPos === "costado";
  if (vertical) {
    // el texto sube por el costado izquierdo
    g.translate(0, SIZE);
    g.rotate(-Math.PI / 2);
  }
  const centered = d.textPos === "centro" || d.textPos === "abajoc";
  const top =
    d.textPos === "arriba" || vertical
      ? PAD
      : d.textPos === "centro"
        ? SIZE / 2 - b.height / 2
        : SIZE - PAD - b.height;
  const x = centered ? SIZE / 2 : PAD;
  g.textAlign = centered ? "center" : "left";
  g.textBaseline = "alphabetic";

  if (bandBehind) {
    g.fillStyle = d.bg;
    g.fillRect(0, top - PAD * 0.55, SIZE, b.height + PAD * 1.1);
  }

  const label = (text: string, baseline: number, fs: number) => {
    if (d.textStyle !== "etiqueta") return;
    const w = g.measureText(text).width;
    const px = fs * 0.22;
    const left = centered ? x - w / 2 : x;
    g.fillStyle = color;
    g.fillRect(left - px, baseline - fs * 0.86, w + px * 2, fs * 1.08);
  };
  const ink = d.textStyle === "etiqueta" ? d.bg : color;

  let y = top + b.fs * 0.78;
  setFont(g, d.font, b.fs);
  for (const l of b.lines) {
    label(l, y, b.fs);
    if (d.textStyle === "contorno") {
      g.strokeStyle = ink;
      g.lineJoin = "round";
      g.lineWidth = Math.max(2.5, b.fs * 0.035);
      g.strokeText(l, x, y);
    } else {
      g.fillStyle = ink;
      g.fillText(l, x, y);
    }
    y += b.fs * 0.98;
  }
  if (b.smalls.length) {
    y = b.lines.length ? y - b.fs * 0.98 + b.smallFs * 1.6 : top + b.smallFs;
    g.font = `500 ${b.smallFs}px ${cssFont("--font-jetbrains-mono", "monospace")}`;
    if (typeof g.fontStretch === "string") g.fontStretch = "normal";
    for (const s of b.smalls) {
      label(s, y, b.smallFs);
      g.fillStyle = ink;
      g.globalAlpha = d.textStyle === "etiqueta" ? 1 : 0.78;
      g.fillText(s, x, y);
      g.globalAlpha = 1;
      y += b.smallFs * (d.textStyle === "etiqueta" ? 1.7 : 1.5);
    }
  }
  g.restore();
}

/** Título repetido de fondo, renglón tras renglón (estilo "Repetido"). */
function drawRepeated(g: Ctx, d: Design, title: string, color: string) {
  if (!title) return;
  g.save();
  setFont(g, d.font, 96);
  g.fillStyle = color;
  g.globalAlpha = 0.13;
  g.textBaseline = "alphabetic";
  const unit = `${title}  `;
  const w = Math.max(60, g.measureText(unit).width);
  for (let row = 0, y = 90; y < SIZE + 96; row++, y += 92) {
    for (let x = -(row % 2) * (w / 2); x < SIZE; x += w) g.fillText(unit, x, y);
  }
  g.restore();
}

function cornerXY(c: Corner, half: number, inset: number) {
  const left = c === "ai" || c === "bi";
  const top = c === "ai" || c === "ad";
  return {
    x: left ? inset + half : SIZE - inset - half,
    y: top ? inset + half : SIZE - inset - half,
  };
}

export function drawCover(
  ctx: CanvasRenderingContext2D,
  d: Design,
  info: { title: string; facts: string },
  icon: CoverIcon | null,
) {
  const g = ctx as Ctx;
  const fg = d.fg ?? contrastOn(d.bg);
  const textColor = d.textColor ?? fg;

  g.save();
  g.globalAlpha = 1;
  g.fillStyle = d.bg;
  g.fillRect(0, 0, SIZE, SIZE);

  if (!OVER_TEXTURES.includes(d.texture)) drawTexture(g, d);

  const rawTitle = info.title.trim();
  const title = d.upper ? rawTitle.toUpperCase() : rawTitle;
  const smalls = [
    d.text === "datos" && info.facts ? (d.upper ? info.facts.toUpperCase() : info.facts) : "",
    d.extra.trim() ? (d.upper ? d.extra.trim().toUpperCase() : d.extra.trim()) : "",
  ].filter(Boolean);
  const withText = d.text !== "nada" && (title.length > 0 || smalls.length > 0);

  if (withText && d.textStyle === "repetido") drawRepeated(g, d, title, textColor);

  // Ícono
  if (icon) {
    g.save();
    g.translate(d.dx, d.dy);
    const sz = SIZE * d.size;
    // si hay texto, el ícono le deja lugar
    let cx = SIZE / 2;
    let cy = SIZE / 2;
    if (withText) {
      if (d.textPos === "abajo" || d.textPos === "abajoc") cy = SIZE * 0.42;
      else if (d.textPos === "arriba") cy = SIZE * 0.58;
      else if (d.textPos === "costado") cx = SIZE * 0.56;
    }
    const n = Math.max(2, Math.round(d.count));
    switch (d.layout) {
      case "esquina": {
        const s = sz * 0.55;
        const p = cornerXY(d.corner, s / 2, PAD);
        drawIconAt(g, icon, d, fg, p.x, p.y, s);
        break;
      }
      case "cortado": {
        const s = sz * 2.1;
        const p = cornerXY(d.corner, s / 2, -s * 0.22);
        drawIconAt(g, icon, d, fg, p.x, p.y, s);
        break;
      }
      case "mosaico": {
        const cell = SIZE / n;
        const s = cell * (0.3 + d.size * 0.75);
        for (let row = -1; row <= n + 1; row++)
          for (let col = -1; col <= n + 1; col++)
            drawIconAt(g, icon, d, fg, col * cell + (row % 2 ? cell / 2 : 0) + cell / 2, row * cell + cell / 2, s);
        break;
      }
      case "fila": {
        const gap = (SIZE - PAD * 2) / n;
        const s = Math.min(sz, gap * 0.86);
        for (let i = 0; i < n; i++) drawIconAt(g, icon, d, fg, PAD + gap * (i + 0.5), cy, s);
        break;
      }
      case "anillo": {
        const R = SIZE * (withText ? 0.25 : 0.3);
        const s = Math.min(sz * 0.55, ((2 * Math.PI * R) / n) * 0.72);
        for (let i = 0; i < n; i++) {
          const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
          drawIconAt(g, icon, d, fg, cx + R * Math.cos(ang), cy + R * Math.sin(ang), s, d.rotate + (ang * 180) / Math.PI + 90);
        }
        break;
      }
      case "eco": {
        const step = sz * 0.1;
        const total = step * (n - 1);
        for (let i = n - 1; i >= 0; i--) {
          const o = i * step - total / 2;
          drawIconAt(g, icon, d, fg, cx + o, cy + o, sz, d.rotate, { alpha: i === 0 ? 1 : 0.14 + 0.5 * (1 - i / n) });
        }
        break;
      }
      case "espejo": {
        const s = sz * 0.62;
        drawIconAt(g, icon, d, fg, cx - s * 0.56, cy, s);
        drawIconAt(g, icon, d, fg, cx + s * 0.56, cy, s, -d.rotate, { mirror: true });
        break;
      }
      case "diagonal": {
        const s = Math.min(sz * 0.6, (SIZE * 1.05) / n);
        const from = PAD + s / 2;
        const to = SIZE - PAD - s / 2;
        for (let i = 0; i < n; i++) {
          const t = n === 1 ? 0.5 : i / (n - 1);
          drawIconAt(g, icon, d, fg, from + (to - from) * t, from + (to - from) * t, s);
        }
        break;
      }
      case "disperso": {
        const rnd = seeded(d.seed);
        for (let i = 0; i < n * 2; i++) {
          const s = sz * (0.25 + rnd() * 0.45);
          drawIconAt(g, icon, d, fg, rnd() * SIZE, rnd() * SIZE, s, d.rotate + (rnd() - 0.5) * 120);
        }
        break;
      }
      default:
        drawIconAt(g, icon, d, fg, cx, cy, sz);
    }
    g.restore();
  }

  // Texto
  if (withText) {
    const roomy = !icon || d.layout === "esquina";
    const block = measureText(g, d, title, smalls, roomy);
    const busy = !!icon && ["mosaico", "disperso", "diagonal", "cortado"].includes(d.layout);
    drawTextBlock(g, d, block, textColor, busy && d.textStyle !== "etiqueta");
  }

  if (OVER_TEXTURES.includes(d.texture)) drawTexture(g, d);
  g.restore();
}

/* ───────── Controles ───────── */

function Swatch({ hex, label, active, onClick }: { hex: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "size-8 shrink-0 rounded-xs border transition-transform",
        active ? "scale-110 border-chip ring-2 ring-primary ring-offset-2 ring-offset-popover" : "border-border hover:scale-105",
      )}
      style={{ background: hex }}
    />
  );
}

function ColorRow({
  value,
  onChange,
  autoLabel,
  pickerLabel,
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  /** Si viene, muestra un botón para volver al color automático. */
  autoLabel?: string;
  pickerLabel: string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {autoLabel && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-pressed={value === null}
          className={cn(
            "h-8 rounded-xs border px-2.5 text-[12px]",
            value === null ? "border-chip bg-chip font-medium text-background" : "border-wave text-chip",
          )}
        >
          {autoLabel}
        </button>
      )}
      {COVER_COLORS.map((c) => (
        <Swatch
          key={c.id}
          hex={c.hex}
          label={c.label}
          active={value?.toLowerCase() === c.hex.toLowerCase()}
          onClick={() => onChange(c.hex)}
        />
      ))}
      <label
        className="relative flex size-8 cursor-pointer items-center justify-center rounded-xs border border-dashed border-wave text-muted-foreground"
        title="Otro color"
      >
        <Plus className="size-3.5" strokeWidth={1.5} />
        <input
          type="color"
          value={value ?? "#F5F5F7"}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 cursor-pointer opacity-0"
          aria-label={pickerLabel}
        />
      </label>
    </div>
  );
}

function Chips<T extends string>({
  items,
  value,
  onChange,
  scroll,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  return (
    <div className={cn("flex gap-1.5", scroll ? "scrollbar-none -mx-gutter overflow-x-auto px-gutter" : "flex-wrap")}>
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => onChange(it.id)}
          className={cn(
            "h-8 shrink-0 rounded-xs border px-3 text-[13px] transition-colors",
            value === it.id ? "border-chip bg-chip font-medium text-background" : "border-wave text-chip hover:border-muted-foreground",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}

function Section({ label, children, extra }: { label: string; children: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="section-label">{label}</span>
        {extra}
      </div>
      {children}
    </section>
  );
}

function Range({
  label,
  value,
  min,
  max,
  step = 1,
  onChange,
  format,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  format: (v: number) => string;
}) {
  return (
    <Section label={label} extra={<span className="data text-xs text-chip">{format(value)}</span>}>
      <div data-vaul-no-drag className="py-1">
        <Slider min={min} max={max} step={step} value={[value]} onValueChange={([v]) => onChange(v)} aria-label={label} />
      </div>
    </Section>
  );
}

function loadDesign(): Design {
  try {
    const raw = window.localStorage.getItem(STORE_KEY);
    if (!raw) return DEFAULT;
    return { ...DEFAULT, ...(JSON.parse(raw) as Partial<Design>) };
  } catch {
    return DEFAULT;
  }
}

/** Hoja para crear la portada. Devuelve la imagen lista (JPG de 1000 × 1000). */
export function CoverMaker({
  open,
  onOpenChange,
  title,
  facts,
  onDone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** "Trap · 140 BPM · Am", para la opción "Título y datos". */
  facts: string;
  onDone: (file: File) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [design, setDesign] = useState<Design>(DEFAULT);
  const [tab, setTab] = useState<Tab>("icono");
  const [category, setCategory] = useState<IconCategory>("musica");
  const [custom, setCustom] = useState<CustomIcon[]>([]);
  const [editing, setEditing] = useState<{ icon: CustomIcon | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const history = useRef<Design[]>([]);
  const lastPush = useRef(0);
  const drag = useRef<{ x: number; y: number; dx: number; dy: number; scale: number } | null>(null);
  const [canUndo, setCanUndo] = useState(false);
  // Al bajar, la vista previa se achica para dejarle más pantalla a los controles
  const [compact, setCompact] = useState(false);

  // Al abrir: trae la última portada armada y los íconos propios guardados
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setCustom(loadCustomIcons());
      setDesign(loadDesign());
      setCanUndo(false);
      setEditing(null);
      setCompact(false);
    }
  }
  useEffect(() => {
    if (open) history.current = [];
  }, [open]);
  // Al cambiar de pestaña o abrir el editor, vuelve arriba (la vista previa queda fija)
  // (si la vista previa estaba chica, sigue chica)
  const programmatic = useRef(false);
  useEffect(() => {
    const el = scroller.current;
    if (!el || el.scrollTop === 0) return;
    programmatic.current = true;
    el.scrollTo({ top: 0 });
  }, [tab, editing]);
  function onScroll(e: React.UIEvent<HTMLDivElement>) {
    const t = e.currentTarget.scrollTop;
    if (programmatic.current) {
      // vuelta arriba al cambiar de pestaña: la vista previa no se agranda sola
      if (t === 0) programmatic.current = false;
      return;
    }
    if (!compact && t > 40) setCompact(true);
    else if (compact && t < 4) setCompact(false);
  }

  const allIcons = useMemo(() => [...COVER_ICONS, ...custom.map(customToCoverIcon)], [custom]);
  const icon = design.icon ? (allIcons.find((i) => i.id === design.icon) ?? COVER_ICONS[0]) : null;
  const info = useMemo(() => ({ title, facts }), [title, facts]);

  function remember(prev: Design) {
    const now = Date.now();
    if (now - lastPush.current < 450 && history.current.length) return;
    lastPush.current = now;
    history.current = [...history.current.slice(-39), prev];
    setCanUndo(true);
  }
  function set(patch: Partial<Design>) {
    setDesign((d) => {
      remember(d);
      return { ...d, ...patch };
    });
  }
  function undo() {
    const prev = history.current.pop();
    if (prev) setDesign(prev);
    lastPush.current = 0;
    setCanUndo(history.current.length > 0);
  }

  // Redibuja cada vez que cambia algo (espera a que carguen las fuentes)
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        const g = canvas.current?.getContext("2d");
        if (alive && g) drawCover(g, design, info, icon);
      }),
    );
    return () => {
      alive = false;
    };
  }, [open, design, info, icon]);

  // Arrastrar la portada mueve el ícono
  function onCanvasDown(e: ReactPointerEvent<HTMLCanvasElement>) {
    if (!icon) return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    lastPush.current = 0;
    remember(design);
    drag.current = { x: e.clientX, y: e.clientY, dx: design.dx, dy: design.dy, scale: SIZE / r.width };
  }
  function onCanvasMove(e: ReactPointerEvent<HTMLCanvasElement>) {
    const s = drag.current;
    if (!s) return;
    const lim = SIZE * 0.6;
    const dx = Math.max(-lim, Math.min(lim, s.dx + (e.clientX - s.x) * s.scale));
    const dy = Math.max(-lim, Math.min(lim, s.dy + (e.clientY - s.y) * s.scale));
    setDesign((d) => ({ ...d, dx: Math.round(dx), dy: Math.round(dy) }));
  }
  function onCanvasUp() {
    drag.current = null;
  }

  function finish() {
    const c = canvas.current;
    if (!c) return;
    setBusy(true);
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(design));
    } catch {
      /* sin lugar o modo privado: no pasa nada */
    }
    c.toBlob(
      (blob) => {
        setBusy(false);
        if (!blob) return;
        onDone(new File([blob], "portada-mute.jpg", { type: "image/jpeg" }));
        onOpenChange(false);
      },
      "image/jpeg",
      0.9,
    );
  }

  function saveIcon(ic: CustomIcon) {
    try {
      setCustom(saveCustomIcon(ic));
    } catch {
      toast.error("No se pudo guardar el ícono en este navegador.");
      return;
    }
    set({ icon: ic.id });
    setCategory("mios");
    setEditing(null);
    toast.success("Ícono guardado. Lo tenés en Mis íconos.");
  }
  function removeIcon(id: string) {
    setCustom(deleteCustomIcon(id));
    if (design.icon === id) set({ icon: "cadena" });
    setEditing(null);
    toast("Ícono borrado.");
  }

  const shown = allIcons.filter((i) => i.category === category);
  const selectedCustom = custom.find((c) => c.id === design.icon) ?? null;
  const fgShown = design.fg ?? contrastOn(design.bg);
  const tileBase = "flex aspect-square items-center justify-center rounded-sm border transition-colors";

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto mt-0! flex h-[96dvh]! max-h-[96dvh]! max-w-lg flex-col">
        <DrawerHeader className="items-start gap-1 px-gutter pt-3 pb-1 text-left">
          <DrawerTitle className="font-display-expanded text-left text-xl">Crear portada</DrawerTitle>
          <DrawerDescription className="sr-only">
            Elegí o dibujá un ícono, acomodalo y dale textura. Arrastrá la portada para moverlo.
          </DrawerDescription>
        </DrawerHeader>

        <div ref={scroller} onScroll={onScroll} className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-gutter">
          {/* Vista previa fija arriba, con las pestañas */}
          <div className="sticky top-0 z-10 -mx-gutter flex flex-col gap-3 border-b border-border bg-popover px-gutter pt-1 pb-3">
            {/* Mientras dibujás un ícono, la portada se esconde para dejarle lugar a la grilla */}
            <div className={cn("flex gap-3", compact ? "items-center" : "items-end", editing && "hidden")}>
              <canvas
                ref={canvas}
                width={SIZE}
                height={SIZE}
                data-vaul-no-drag
                onPointerDown={onCanvasDown}
                onPointerMove={onCanvasMove}
                onPointerUp={onCanvasUp}
                onPointerCancel={onCanvasUp}
                className={cn(
                  "aspect-square touch-none rounded-md border border-border motion-safe:transition-[width] motion-safe:duration-200",
                  compact ? "w-[84px]" : "w-[52%] max-w-[240px]",
                  icon && "cursor-grab active:cursor-grabbing",
                )}
                aria-label="Vista previa de la portada. Arrastrá para mover el ícono."
              />
              <div className={cn("flex gap-2", compact ? "flex-row flex-wrap" : "flex-col")}>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Al azar"
                  onClick={() => set(randomDesign(design, allIcons.map((i) => i.id)))}
                >
                  <Dices strokeWidth={1.5} /> <span className={cn(compact && "sr-only")}>Al azar</span>
                </Button>
                <Button type="button" variant="outline" size="sm" aria-label="Deshacer" onClick={undo} disabled={!canUndo}>
                  <Undo2 strokeWidth={1.5} /> <span className={cn(compact && "sr-only")}>Deshacer</span>
                </Button>
                {(design.dx !== 0 || design.dy !== 0) && (
                  <Button type="button" variant="outline" size="sm" aria-label="Centrar" onClick={() => set({ dx: 0, dy: 0 })}>
                    <Crosshair strokeWidth={1.5} /> <span className={cn(compact && "sr-only")}>Centrar</span>
                  </Button>
                )}
                {compact && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    aria-label="Ver la portada grande"
                    onClick={() => {
                      setCompact(false);
                      scroller.current?.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                  >
                    <Maximize2 strokeWidth={1.5} />
                  </Button>
                )}
              </div>
            </div>
            <div role="tablist" aria-label="Partes de la portada" className="grid grid-cols-4 gap-1 rounded-sm border border-border p-0.5">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  onClick={() => {
                    setTab(t.id);
                    setEditing(null);
                  }}
                  className={cn(
                    "h-8 rounded-xs text-[13px] transition-colors",
                    tab === t.id ? "bg-chip font-medium text-background" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex min-h-[calc(96dvh-180px)] flex-col gap-5 py-4">
            {tab === "icono" && editing && (
              <IconEditor
                key={editing.icon?.id ?? "nuevo"}
                initial={editing.icon}
                base={icon}
                suggestedName={`Mi ícono ${custom.length + 1}`}
                onSave={saveIcon}
                onCancel={() => setEditing(null)}
                onDelete={editing.icon ? () => removeIcon(editing.icon!.id) : undefined}
              />
            )}

            {tab === "icono" && !editing && (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => set({ icon: null })}
                    aria-pressed={design.icon === null}
                    className={cn(
                      "flex h-10 items-center justify-center gap-2 rounded-sm border text-[13px] transition-colors",
                      design.icon === null ? "border-primary bg-primary/15 text-primary" : "border-border text-chip hover:border-wave",
                    )}
                  >
                    <Ban className="size-4" strokeWidth={1.5} /> Sin ícono
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing({ icon: null })}
                    className="flex h-10 items-center justify-center gap-2 rounded-sm border border-dashed border-wave text-[13px] text-chip transition-colors hover:border-muted-foreground"
                  >
                    <Pencil className="size-4" strokeWidth={1.5} /> Crear el tuyo
                  </button>
                </div>

                <Chips items={ICON_CATEGORIES} value={category} onChange={setCategory} scroll />

                {category === "mios" && shown.length === 0 ? (
                  <div className="flex flex-col items-start gap-3 rounded-sm border border-dashed border-border p-4">
                    <p className="text-sm text-muted-foreground">
                      Todavía no dibujaste ninguno. Los que hagas quedan guardados en este navegador para usarlos en tus próximos temas.
                    </p>
                    <Button type="button" variant="outline" size="sm" onClick={() => setEditing({ icon: null })}>
                      <Pencil strokeWidth={1.5} /> Dibujar un ícono
                    </Button>
                  </div>
                ) : (
                  <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-8">
                    {shown.map((ic) => (
                      <button
                        key={ic.id}
                        type="button"
                        onClick={() => set({ icon: ic.id })}
                        aria-label={ic.label}
                        aria-pressed={design.icon === ic.id}
                        title={ic.label}
                        className={cn(
                          tileBase,
                          design.icon === ic.id ? "border-primary bg-primary/15 text-primary" : "border-border text-chip hover:border-wave",
                        )}
                      >
                        <IconGlyph icon={ic} className="size-6" />
                      </button>
                    ))}
                    {category === "mios" && (
                      <button
                        type="button"
                        onClick={() => setEditing({ icon: null })}
                        aria-label="Dibujar otro ícono"
                        title="Dibujar otro"
                        className={cn(tileBase, "border-dashed border-wave text-muted-foreground hover:border-muted-foreground")}
                      >
                        <Plus className="size-5" strokeWidth={1.5} />
                      </button>
                    )}
                  </div>
                )}

                {selectedCustom && (
                  <Button type="button" variant="outline" size="sm" className="self-start" onClick={() => setEditing({ icon: selectedCustom })}>
                    <Pencil strokeWidth={1.5} /> Editar “{selectedCustom.label}”
                  </Button>
                )}

                <Section label="Color del ícono">
                  <ColorRow value={design.fg} onChange={(fg) => set({ fg })} autoLabel="Auto" pickerLabel="Otro color de ícono" />
                </Section>

                <Section label="Grosor del trazo">
                  <Chips
                    items={STROKES}
                    value={STROKES.reduce((a, b) => (Math.abs(b.value - design.stroke) < Math.abs(a.value - design.stroke) ? b : a)).id}
                    onChange={(id) => set({ stroke: STROKES.find((s) => s.id === id)!.value })}
                  />
                </Section>
              </>
            )}

            {tab === "acomodo" && (
              <>
                {!icon && (
                  <p className="rounded-sm border border-dashed border-border p-3 text-sm text-muted-foreground">
                    Elegiste “Sin ícono”. Esto se aplica cuando haya uno.
                  </p>
                )}
                <Section label="Cómo se acomoda">
                  <Chips items={LAYOUTS} value={design.layout} onChange={(layout) => set({ layout })} />
                </Section>
                {USES_CORNER.includes(design.layout) && (
                  <Section label="Qué esquina">
                    <Chips items={CORNERS} value={design.corner} onChange={(corner) => set({ corner })} />
                  </Section>
                )}
                {USES_COUNT.includes(design.layout) && (
                  <Range
                    label="Cantidad"
                    value={design.count}
                    min={2}
                    max={12}
                    onChange={(count) => set({ count })}
                    format={(v) => (design.layout === "disperso" ? `${v * 2}` : `${v}`)}
                  />
                )}
                {design.layout === "disperso" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() => set({ seed: Math.floor(Math.random() * 100000) + 1 })}
                  >
                    <Shuffle strokeWidth={1.5} /> Mezclar
                  </Button>
                )}
                <Range
                  label="Tamaño"
                  value={Math.round(design.size * 100)}
                  min={20}
                  max={90}
                  onChange={(v) => set({ size: v / 100 })}
                  format={(v) => `${v}%`}
                />
                <Range
                  label="Giro"
                  value={design.rotate}
                  min={-180}
                  max={180}
                  step={5}
                  onChange={(rotate) => set({ rotate })}
                  format={(v) => `${v}°`}
                />
                <Section label="Marco">
                  <Chips items={FRAMES} value={design.frame} onChange={(frame) => set({ frame })} />
                </Section>
                <Section label="Efecto">
                  <Chips items={EFFECTS} value={design.effect} onChange={(effect) => set({ effect })} />
                </Section>
                <p className="text-xs text-muted-foreground">Tip: arrastrá la portada con el dedo para correr el ícono.</p>
              </>
            )}

            {tab === "fondo" && (
              <>
                <Section label="Color de fondo">
                  <ColorRow value={design.bg} onChange={(bg) => bg && set({ bg })} pickerLabel="Otro color de fondo" />
                </Section>
                <Section label="Textura">
                  <Chips items={TEXTURES} value={design.texture} onChange={(texture) => set({ texture })} />
                </Section>
                {design.texture !== "liso" && (
                  <Range
                    label="Intensidad"
                    value={Math.round(design.intensity * 100)}
                    min={30}
                    max={200}
                    step={5}
                    onChange={(v) => set({ intensity: v / 100 })}
                    format={(v) => `${v}%`}
                  />
                )}
                {design.texture !== "liso" && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="self-start"
                    onClick={() => set({ seed: Math.floor(Math.random() * 100000) + 1 })}
                  >
                    <Shuffle strokeWidth={1.5} /> Otra variante
                  </Button>
                )}
              </>
            )}

            {tab === "texto" && (
              <>
                <Section label="Qué dice">
                  <Chips items={TEXTS} value={design.text} onChange={(text) => set({ text })} />
                  {!title.trim() && design.text !== "nada" && (
                    <span className="text-xs text-muted-foreground">Poné el título del tema y aparece acá.</span>
                  )}
                </Section>
                {design.text !== "nada" && (
                  <>
                    <label className="flex flex-col gap-2.5">
                      <span className="section-label">Línea extra</span>
                      <Input
                        value={design.extra}
                        maxLength={40}
                        placeholder="prod. tu_usuario · 2026"
                        onChange={(e) => set({ extra: e.target.value })}
                      />
                    </label>
                    <Section label="Letra">
                      <Chips items={FONTS} value={design.font} onChange={(font) => set({ font })} />
                    </Section>
                    <Section label="Dónde va">
                      <Chips items={TEXT_POS} value={design.textPos} onChange={(textPos) => set({ textPos })} />
                    </Section>
                    <Section label="Estilo">
                      <Chips items={TEXT_STYLES} value={design.textStyle} onChange={(textStyle) => set({ textStyle })} />
                    </Section>
                    <Section label="Mayúsculas">
                      <Chips
                        items={[
                          { id: "si", label: "MAYÚSCULAS" },
                          { id: "no", label: "Como lo escribí" },
                        ]}
                        value={design.upper ? "si" : "no"}
                        onChange={(v) => set({ upper: v === "si" })}
                      />
                    </Section>
                    <Range
                      label="Tamaño del texto"
                      value={Math.round(design.textSize * 100)}
                      min={60}
                      max={150}
                      step={5}
                      onChange={(v) => set({ textSize: v / 100 })}
                      format={(v) => `${v}%`}
                    />
                    <Section label="Color del texto">
                      <ColorRow
                        value={design.textColor}
                        onChange={(textColor) => set({ textColor })}
                        autoLabel="Igual al ícono"
                        pickerLabel="Otro color de texto"
                      />
                    </Section>
                  </>
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-3 border-t border-border px-gutter pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          <span className="size-4 shrink-0 rounded-xs border border-border" style={{ background: design.bg }} aria-hidden />
          <span className="size-4 shrink-0 rounded-xs border border-border" style={{ background: fgShown }} aria-hidden />
          <div className="flex-1" />
          <Button type="button" size="lg" onClick={finish} disabled={busy || !!editing}>
            {busy && <Loader2 className="animate-spin" />} Usar esta portada
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
