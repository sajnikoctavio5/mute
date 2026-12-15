"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Contrast,
  Copy,
  Eraser,
  FlipHorizontal2,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  PIXEL_GRID,
  pixelsToPath,
  type CoverIcon,
  type CustomIcon,
} from "@/lib/cover-icons";
import { cn } from "@/lib/utils";

const N = PIXEL_GRID;
const EMPTY = "0".repeat(N * N);

/** Dibuja un ícono (SVG) a partir de sus trazos. Lo usan la grilla y el editor. */
export function IconGlyph({
  icon,
  className,
  strokeWidth = 1.6,
}: {
  icon: CoverIcon;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {icon.parts.map((p, i) => (
        <path
          key={i}
          d={p.d}
          fill={p.fill ? "currentColor" : "none"}
          stroke={p.fill ? "none" : "currentColor"}
          fillRule={p.evenodd ? "evenodd" : "nonzero"}
        />
      ))}
    </svg>
  );
}

/** Pasa un ícono de línea a píxeles (para usarlo de base y retocarlo). */
function rasterize(icon: CoverIcon): string {
  const px = 10; // cada píxel del editor = 10 × 10 en el canvas de prueba
  const c = document.createElement("canvas");
  c.width = c.height = N * px;
  const g = c.getContext("2d");
  if (!g) return EMPTY;
  const scale = (N * px) / 20; // la grilla del editor cubre de 2 a 22
  g.scale(scale, scale);
  g.translate(-2, -2);
  g.lineWidth = 1.9;
  g.lineCap = "round";
  g.lineJoin = "round";
  for (const p of icon.parts) {
    const path = new Path2D(p.d);
    if (p.fill) g.fill(path, p.evenodd ? "evenodd" : "nonzero");
    else g.stroke(path);
  }
  const data = g.getImageData(0, 0, N * px, N * px).data;
  let out = "";
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      let sum = 0;
      for (let j = 0; j < px; j++)
        for (let i = 0; i < px; i++)
          sum += data[((y * px + j) * N * px + (x * px + i)) * 4 + 3];
      out += sum / (px * px * 255) > 0.28 ? "1" : "0";
    }
  return out;
}

function shift(bits: string, dx: number, dy: number) {
  let out = "";
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const sx = x - dx;
      const sy = y - dy;
      out += sx >= 0 && sx < N && sy >= 0 && sy < N ? bits[sy * N + sx] : "0";
    }
  return out;
}

/**
  Editor de íconos propios: una grilla de 16 × 16 como un secuenciador.
  Tocás para prender o apagar, y arrastrás para pintar varios de una.
*/
export function IconEditor({
  initial,
  base,
  suggestedName,
  onSave,
  onCancel,
  onDelete,
}: {
  initial: CustomIcon | null;
  /** Ícono elegido ahora, para "Partir del elegido". */
  base: CoverIcon | null;
  suggestedName: string;
  onSave: (icon: CustomIcon) => void;
  onCancel: () => void;
  onDelete?: () => void;
}) {
  const [bits, setBits] = useState(initial?.bits ?? EMPTY);
  const [name, setName] = useState(initial?.label ?? suggestedName);
  const [mirror, setMirror] = useState(false);
  const grid = useRef<HTMLDivElement>(null);
  const paint = useRef<"0" | "1" | null>(null);
  const empty = !bits.includes("1");

  function cellAt(e: ReactPointerEvent) {
    const r = grid.current?.getBoundingClientRect();
    if (!r) return null;
    const x = Math.floor(((e.clientX - r.left) / r.width) * N);
    const y = Math.floor(((e.clientY - r.top) / r.height) * N);
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    return { x, y };
  }

  function setCell(x: number, y: number, v: "0" | "1") {
    setBits((b) => {
      const arr = b.split("");
      arr[y * N + x] = v;
      if (mirror) arr[y * N + (N - 1 - x)] = v;
      return arr.join("");
    });
  }

  function onDown(e: ReactPointerEvent<HTMLDivElement>) {
    const c = cellAt(e);
    if (!c) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    paint.current = bits[c.y * N + c.x] === "1" ? "0" : "1";
    setCell(c.x, c.y, paint.current);
  }
  function onMove(e: ReactPointerEvent<HTMLDivElement>) {
    if (!paint.current) return;
    const c = cellAt(e);
    if (c) setCell(c.x, c.y, paint.current);
  }
  function onUp() {
    paint.current = null;
  }

  const preview: CoverIcon = {
    id: "preview",
    label: name,
    category: "mios",
    parts: [{ d: pixelsToPath(bits) || "M0 0", fill: true }],
  };

  const tool =
    "flex h-9 items-center justify-center gap-1.5 rounded-xs border border-wave px-2.5 text-[13px] text-chip transition-colors hover:border-muted-foreground disabled:opacity-40";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div
          ref={grid}
          data-vaul-no-drag
          role="grid"
          aria-label="Grilla para dibujar el ícono, 16 por 16"
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className="grid aspect-square w-full max-w-[300px] touch-none select-none overflow-hidden rounded-sm border border-border bg-background"
          style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}
        >
          {Array.from(bits).map((b, i) => {
            const x = i % N;
            const y = Math.floor(i / N);
            return (
              <div
                key={i}
                className={cn(
                  "border-[0.5px] border-border/60",
                  b === "1" ? "bg-primary" : (x + y) % 2 ? "bg-elevated/50" : "",
                  // guías del centro, como en un piano roll
                  x === N / 2 && "border-l-wave",
                  y === N / 2 && "border-t-wave",
                )}
              />
            );
          })}
        </div>
        <div className="flex shrink-0 flex-col items-center gap-1.5">
          <div className="flex size-16 items-center justify-center rounded-sm border border-border bg-background text-foreground">
            <IconGlyph icon={preview} className="size-12" />
          </div>
          <span className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">
            Así queda
          </span>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        Tocá un cuadrito para prenderlo o apagarlo. Arrastrá el dedo para pintar varios.
      </p>

      <div className="flex flex-wrap gap-1.5">
        <button
          type="button"
          className={cn(tool, mirror && "border-chip bg-chip font-medium text-background")}
          aria-pressed={mirror}
          onClick={() => setMirror((m) => !m)}
        >
          <FlipHorizontal2 className="size-4" strokeWidth={1.5} /> Espejo
        </button>
        <button type="button" className={tool} onClick={() => setBits((b) => b.replace(/[01]/g, (c) => (c === "1" ? "0" : "1")))}>
          <Contrast className="size-4" strokeWidth={1.5} /> Invertir
        </button>
        <button type="button" className={tool} disabled={!base} onClick={() => base && setBits(rasterize(base))}>
          <Copy className="size-4" strokeWidth={1.5} /> Partir del elegido
        </button>
        <button type="button" className={tool} disabled={empty} onClick={() => setBits(EMPTY)}>
          <Eraser className="size-4" strokeWidth={1.5} /> Borrar todo
        </button>
        <div className="flex gap-1" role="group" aria-label="Mover el dibujo">
          {(
            [
              [ArrowLeft, -1, 0, "Mover a la izquierda"],
              [ArrowUp, 0, -1, "Mover arriba"],
              [ArrowDown, 0, 1, "Mover abajo"],
              [ArrowRight, 1, 0, "Mover a la derecha"],
            ] as const
          ).map(([Icon, dx, dy, label]) => (
            <button
              key={label}
              type="button"
              className={cn(tool, "w-9 px-0")}
              aria-label={label}
              title={label}
              disabled={empty}
              onClick={() => setBits((b) => shift(b, dx, dy))}
            >
              <Icon className="size-4" strokeWidth={1.5} />
            </button>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="section-label">Nombre</span>
        <Input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} />
      </label>

      <div className="flex items-center gap-2">
        {onDelete && (
          <Button type="button" variant="outline" size="sm" onClick={onDelete} aria-label="Borrar este ícono">
            <Trash2 strokeWidth={1.5} /> Borrar
          </Button>
        )}
        <div className="flex-1" />
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button
          type="button"
          disabled={empty}
          onClick={() =>
            onSave({
              id: initial?.id ?? `mio-${Date.now().toString(36)}`,
              label: name.trim() || suggestedName,
              bits,
              created: initial?.created ?? Date.now(),
            })
          }
        >
          Guardar ícono
        </Button>
      </div>
    </div>
  );
}
