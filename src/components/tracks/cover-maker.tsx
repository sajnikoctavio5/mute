"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Dices, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Slider } from "@/components/ui/slider";
import {
  COVER_COLORS,
  COVER_ICONS,
  contrastOn,
  type CoverIcon,
} from "@/lib/cover-icons";
import { cn } from "@/lib/utils";

/*
  Creador de portadas: el productor elige un ícono del under (cadena, tecladito, caritas, auto, plata…),
  el color de fondo y del ícono, cómo se acomoda, una textura y si lleva el título.
  Se dibuja en un canvas de 1000 × 1000 y se sube como cualquier portada.
*/

type Layout = "grande" | "mosaico" | "esquina";
type Texture = "liso" | "grano" | "lineas" | "grilla";
type TextMode = "nada" | "titulo" | "datos";

type Design = {
  icon: string;
  bg: string;
  fg: string | null; // null = automático (contraste con el fondo)
  layout: Layout;
  texture: Texture;
  text: TextMode;
  size: number; // 0.3 a 0.8 del ancho
};

const SIZE = 1000;
const LAYOUTS: { id: Layout; label: string }[] = [
  { id: "grande", label: "Grande" },
  { id: "mosaico", label: "Mosaico" },
  { id: "esquina", label: "Esquina" },
];
const TEXTURES: { id: Texture; label: string }[] = [
  { id: "liso", label: "Liso" },
  { id: "grano", label: "Grano" },
  { id: "lineas", label: "Líneas" },
  { id: "grilla", label: "Grilla" },
];
const TEXTS: { id: TextMode; label: string }[] = [
  { id: "nada", label: "Sin texto" },
  { id: "titulo", label: "Título" },
  { id: "datos", label: "Título y datos" },
];

function pick<T>(list: readonly T[]) {
  return list[Math.floor(Math.random() * list.length)];
}

function randomDesign(): Design {
  const bg = pick(COVER_COLORS).hex;
  const fgOptions = COVER_COLORS.filter((c) => c.hex !== bg);
  return {
    icon: pick(COVER_ICONS).id,
    bg,
    fg: Math.random() < 0.5 ? null : pick(fgOptions).hex,
    layout: pick(LAYOUTS).id,
    texture: pick(TEXTURES).id,
    text: pick(TEXTS).id,
    size: 0.4 + Math.random() * 0.3,
  };
}

/** Número pseudoaleatorio estable (la textura de grano no "baila" al cambiar otra cosa). */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function cssFont(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim();
  return v || fallback;
}

function drawIcon(
  g: CanvasRenderingContext2D,
  icon: CoverIcon,
  cx: number,
  cy: number,
  size: number,
  color: string,
) {
  const s = size / 24;
  g.save();
  g.translate(cx - size / 2, cy - size / 2);
  g.scale(s, s);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = 1.6;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const part of icon.parts) {
    const path = new Path2D(part.d);
    if (part.fill) g.fill(path);
    else g.stroke(path);
  }
  g.restore();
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

export function drawCover(
  g: CanvasRenderingContext2D,
  d: Design,
  info: { title: string; facts: string },
) {
  const fg = d.fg ?? contrastOn(d.bg);
  const icon = COVER_ICONS.find((i) => i.id === d.icon) ?? COVER_ICONS[0];
  const pad = SIZE * 0.07;

  // Fondo
  g.fillStyle = d.bg;
  g.fillRect(0, 0, SIZE, SIZE);

  // Textura (muy sutil)
  const tone = contrastOn(d.bg) === "#121212" ? "0,0,0" : "255,255,255";
  if (d.texture === "grano") {
    const r = seeded(7);
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${r() > 0.5 ? tone : "0,0,0"},${0.05 + r() * 0.07})`;
      g.fillRect(r() * SIZE, r() * SIZE, 2, 2);
    }
  } else if (d.texture === "lineas") {
    g.fillStyle = `rgba(${tone},0.07)`;
    for (let y = 0; y < SIZE; y += 14) g.fillRect(0, y, SIZE, 3);
  } else if (d.texture === "grilla") {
    g.fillStyle = `rgba(${tone},0.08)`;
    for (let x = 0; x < SIZE; x += 62.5) g.fillRect(x, 0, 2, SIZE);
    for (let y = 0; y < SIZE; y += 62.5) g.fillRect(0, y, SIZE, 2);
  }

  const withText = d.text !== "nada" && info.title.trim().length > 0;

  // Ícono
  if (d.layout === "mosaico") {
    const cell = SIZE * (0.16 + d.size * 0.12);
    const n = Math.ceil(SIZE / cell) + 1;
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        const x = col * cell + (row % 2 ? cell / 2 : 0);
        drawIcon(g, icon, x, row * cell + cell / 2, cell * 0.62, fg);
      }
    }
  } else if (d.layout === "esquina") {
    const sz = SIZE * d.size * 0.55;
    drawIcon(g, icon, pad + sz / 2, pad + sz / 2, sz, fg);
  } else {
    const sz = SIZE * d.size;
    drawIcon(g, icon, SIZE / 2, withText ? SIZE * 0.42 : SIZE / 2, sz, fg);
  }

  // Texto: título en Archivo expandida y datos en mono, abajo a la izquierda
  if (withText) {
    const display = cssFont("--font-archivo", "Arial Black");
    const mono = cssFont("--font-jetbrains-mono", "monospace");
    const title = info.title.trim().toUpperCase();
    let fs = d.layout === "esquina" ? 120 : 84;
    let lines: string[] = [];
    const maxLines = d.layout === "esquina" ? 4 : 2;
    for (; fs >= 40; fs -= 6) {
      g.font = `900 ${fs}px ${display}`;
      (g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch =
        "expanded";
      lines = wrap(g, title, SIZE - pad * 2);
      if (
        lines.length <= maxLines &&
        lines.every((l) => g.measureText(l).width <= SIZE - pad * 2)
      )
        break;
    }
    lines = lines.slice(0, maxLines);
    const factsH = d.text === "datos" && info.facts ? 46 : 0;
    let y = SIZE - pad - factsH - (lines.length - 1) * fs * 0.98;
    if (d.layout === "mosaico") {
      // Franja para que el texto se lea arriba del mosaico
      g.fillStyle = d.bg;
      g.fillRect(0, y - fs * 0.95, SIZE, SIZE - (y - fs * 0.95));
    }
    g.fillStyle = fg;
    g.textBaseline = "alphabetic";
    for (const l of lines) {
      g.fillText(l, pad, y);
      y += fs * 0.98;
    }
    if (factsH) {
      g.font = `500 30px ${mono}`;
      (g as CanvasRenderingContext2D & { fontStretch?: string }).fontStretch =
        "normal";
      g.globalAlpha = 0.75;
      g.fillText(info.facts.toUpperCase(), pad, SIZE - pad);
      g.globalAlpha = 1;
    }
  }
}

function Swatch({
  hex,
  label,
  active,
  onClick,
}: {
  hex: string;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
      className={cn(
        "size-8 shrink-0 rounded-xs border transition-transform",
        active
          ? "scale-110 border-chip ring-2 ring-primary ring-offset-2 ring-offset-popover"
          : "border-border hover:scale-105",
      )}
      style={{ background: hex }}
    />
  );
}

function Chips<T extends string>({
  items,
  value,
  onChange,
}: {
  items: { id: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((it) => (
        <button
          key={it.id}
          type="button"
          aria-pressed={value === it.id}
          onClick={() => onChange(it.id)}
          className={cn(
            "h-8 rounded-xs border px-3 text-[13px] transition-colors",
            value === it.id
              ? "border-chip bg-chip font-medium text-background"
              : "border-wave text-chip hover:border-muted-foreground",
          )}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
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
  const [design, setDesign] = useState<Design>({
    icon: "cadena",
    bg: "#FF4D2D",
    fg: null,
    layout: "grande",
    texture: "grano",
    text: "titulo",
    size: 0.55,
  });
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<Design>) =>
    setDesign((d) => ({ ...d, ...patch }));
  const info = useMemo(() => ({ title, facts }), [title, facts]);

  // Redibuja cada vez que cambia algo (espera a que carguen las fuentes)
  useEffect(() => {
    if (!open) return;
    let alive = true;
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => {
        const g = canvas.current?.getContext("2d");
        if (alive && g) drawCover(g, design, info);
      }),
    );
    return () => {
      alive = false;
    };
  }, [open, design, info]);

  function finish() {
    const c = canvas.current;
    if (!c) return;
    setBusy(true);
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

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[94dvh] max-w-lg">
        <DrawerHeader className="items-start gap-2 px-gutter pt-5 text-left">
          <DrawerTitle className="font-display-expanded text-left text-2xl">
            Crear portada
          </DrawerTitle>
          <DrawerDescription className="text-left">
            Elegí un ícono, los colores y listo.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-5 overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <div className="flex items-end gap-3">
            <canvas
              ref={canvas}
              width={SIZE}
              height={SIZE}
              className="aspect-square w-[62%] max-w-[260px] rounded-md border border-border"
              aria-label="Vista previa de la portada"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDesign(randomDesign())}
            >
              <Dices strokeWidth={1.5} /> Al azar
            </Button>
          </div>

          <section className="flex flex-col gap-2">
            <span className="section-label">Ícono</span>
            <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
              {COVER_ICONS.map((ic) => (
                <button
                  key={ic.id}
                  type="button"
                  onClick={() => set({ icon: ic.id })}
                  aria-label={ic.label}
                  aria-pressed={design.icon === ic.id}
                  title={ic.label}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-sm border transition-colors",
                    design.icon === ic.id
                      ? "border-primary bg-primary/15 text-primary"
                      : "border-border text-chip hover:border-wave",
                  )}
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="size-6"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.6}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {ic.parts.map((p, i) => (
                      <path
                        key={i}
                        d={p.d}
                        fill={p.fill ? "currentColor" : "none"}
                        stroke={p.fill ? "none" : "currentColor"}
                      />
                    ))}
                  </svg>
                </button>
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <span className="section-label">Fondo</span>
            <div className="flex flex-wrap items-center gap-2">
              {COVER_COLORS.map((c) => (
                <Swatch
                  key={c.id}
                  hex={c.hex}
                  label={c.label}
                  active={design.bg.toLowerCase() === c.hex.toLowerCase()}
                  onClick={() => set({ bg: c.hex })}
                />
              ))}
              <label
                className="relative flex size-8 cursor-pointer items-center justify-center rounded-xs border border-dashed border-wave text-xs text-muted-foreground"
                title="Otro color"
              >
                +
                <input
                  type="color"
                  value={design.bg}
                  onChange={(e) => set({ bg: e.target.value })}
                  className="absolute inset-0 cursor-pointer opacity-0"
                  aria-label="Otro color de fondo"
                />
              </label>
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <span className="section-label">Color del ícono</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => set({ fg: null })}
                aria-pressed={design.fg === null}
                className={cn(
                  "h-8 rounded-xs border px-2.5 text-[12px]",
                  design.fg === null
                    ? "border-chip bg-chip font-medium text-background"
                    : "border-wave text-chip",
                )}
              >
                Auto
              </button>
              {COVER_COLORS.map((c) => (
                <Swatch
                  key={c.id}
                  hex={c.hex}
                  label={c.label}
                  active={design.fg?.toLowerCase() === c.hex.toLowerCase()}
                  onClick={() => set({ fg: c.hex })}
                />
              ))}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <span className="section-label">Cómo se acomoda</span>
            <Chips
              items={LAYOUTS}
              value={design.layout}
              onChange={(layout) => set({ layout })}
            />
          </section>

          <section className="flex flex-col gap-3" data-vaul-no-drag>
            <span className="section-label">Tamaño del ícono</span>
            <Slider
              min={30}
              max={80}
              step={1}
              value={[Math.round(design.size * 100)]}
              onValueChange={([v]) => set({ size: v / 100 })}
              aria-label="Tamaño del ícono"
            />
          </section>

          <section className="flex flex-col gap-2">
            <span className="section-label">Textura</span>
            <Chips
              items={TEXTURES}
              value={design.texture}
              onChange={(texture) => set({ texture })}
            />
          </section>

          <section className="flex flex-col gap-2">
            <span className="section-label">Texto</span>
            <Chips
              items={TEXTS}
              value={design.text}
              onChange={(text) => set({ text })}
            />
            {!title.trim() && design.text !== "nada" && (
              <span className="text-xs text-muted-foreground">
                Poné el título del tema y aparece acá.
              </span>
            )}
          </section>

          <Button type="button" size="lg" onClick={finish} disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Usar esta portada
          </Button>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
