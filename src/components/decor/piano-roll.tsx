"use client";

import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { useRef, useState } from "react";

import { cn } from "@/lib/utils";

/*
  Piano roll decorativo (diseño propio, estilo DAW genérico).
  Se mueve con el scroll: el panel se "acuesta" al entrar, el cabezal avanza
  y las notas se pintan de naranja a medida que el cabezal pasa, como la onda del reproductor.
*/

const STEPS = 32;
const ROWS = ["B", "A#", "A", "G#", "G", "F#", "F", "E", "D#", "D", "C#", "C"] as const;
const BLACK = new Set(["A#", "G#", "F#", "D#", "C#"]);

// [paso inicial, largo, fila, velocity] — una progresión en La menor.
const NOTES: [number, number, number, number][] = [
  [0, 4, 2, 0.9], [0, 4, 11, 0.55], [4, 2, 7, 0.7], [6, 2, 4, 0.8],
  [8, 3, 2, 0.95], [11, 1, 0, 0.6], [12, 4, 9, 0.7], [12, 4, 6, 0.45],
  [16, 4, 6, 0.9], [16, 4, 11, 0.5], [20, 2, 7, 0.7], [22, 2, 9, 0.6],
  [24, 6, 2, 1], [24, 6, 7, 0.6], [30, 2, 4, 0.8],
];

const W = 10; // ancho de un paso en el viewBox
const H = 10; // alto de una fila

export function PianoRoll({ className }: { className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const [step, setStep] = useState(reduce ? 20 : 0);

  // Entrada: de inclinado y chico a plano.
  const { scrollYProgress: enter } = useScroll({ target: ref, offset: ["start end", "center center"] });
  const rotateX = useTransform(enter, [0, 1], [28, 0]);
  const scale = useTransform(enter, [0, 1], [0.88, 1]);
  const y = useTransform(enter, [0, 1], [40, 0]);

  // Recorrido del cabezal mientras el panel está en pantalla.
  const { scrollYProgress: pass } = useScroll({ target: ref, offset: ["start 0.9", "end 0.1"] });
  const head = useTransform(pass, [0, 1], [0, STEPS]);
  const headLeft = useTransform(head, (s) => `${(s / STEPS) * 100}%`);
  const gridX = useTransform(pass, [0, 1], ["0%", "-4%"]);

  useMotionValueEvent(head, "change", (s) => {
    if (!reduce) setStep(Math.max(0, Math.min(STEPS - 1, Math.floor(s))));
  });

  const activeRows = new Set(NOTES.filter(([s, l]) => step >= s && step < s + l).map(([, , r]) => r));
  const counter = `${Math.floor(step / 16) + 1}.${Math.floor((step % 16) / 4) + 1}.${(step % 4) + 1}`;

  return (
    <div ref={ref} className={cn("[perspective:1200px]", className)} aria-hidden>
      <motion.div
        style={reduce ? undefined : { rotateX, scale, y, transformOrigin: "50% 100%" }}
        className="overflow-hidden rounded-lg border border-border bg-card select-none"
      >
        {/* Barra superior */}
        <div className="flex items-center justify-between gap-3 border-b border-border px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="size-2 rounded-[2px] bg-primary" />
            <span className="section-label text-chip">Piano roll</span>
            <span className="hidden text-xs text-muted-foreground sm:inline">· Pattern 1</span>
          </div>
          <div className="data flex items-center gap-3 text-[10px] text-muted-foreground">
            <span>140 BPM</span>
            <span className="hidden min-[380px]:inline">A MIN</span>
            <span>4/4</span>
            <span className="rounded-xs border border-wave px-1.5 py-0.5 text-chip tabular-nums">{counter}</span>
          </div>
        </div>

        <div className="flex">
          {/* Teclado */}
          <div className="flex w-7 shrink-0 flex-col border-r border-border">
            {ROWS.map((n, r) => (
              <div
                key={n}
                className={cn(
                  "flex flex-1 items-center justify-end border-b border-background/60 pr-0.5 transition-colors duration-150",
                  BLACK.has(n) ? "bg-[#0d0d0e]" : "bg-[#d9d9de]",
                  activeRows.has(r) && "bg-primary",
                )}
              >
                {n === "C" && <span className="data text-[7px] text-background">C4</span>}
              </div>
            ))}
          </div>

          {/* Grilla + notas */}
          <div className="relative flex-1 overflow-hidden">
            <div className="data flex border-b border-border text-[8px] text-muted-foreground">
              {[1, 2].map((bar) => (
                <span key={bar} className="flex-1 border-l border-wave/60 px-1 py-0.5 first:border-l-0">
                  {bar}
                </span>
              ))}
            </div>
            <motion.svg
              style={reduce ? undefined : { x: gridX }}
              viewBox={`0 0 ${STEPS * W} ${ROWS.length * H}`}
              preserveAspectRatio="none"
              className="block h-[150px] w-[104%] sm:h-[180px]"
            >
              {ROWS.map((n, r) => (
                <rect key={n} x={0} y={r * H} width={STEPS * W} height={H} fill={BLACK.has(n) ? "#171719" : "#1c1c1e"} />
              ))}
              {Array.from({ length: STEPS + 1 }, (_, s) => (
                <line
                  key={s}
                  x1={s * W}
                  x2={s * W}
                  y1={0}
                  y2={ROWS.length * H}
                  stroke={s % 16 === 0 ? "#4a4a50" : s % 4 === 0 ? "#34343a" : "#242427"}
                  strokeWidth={s % 4 === 0 ? 0.6 : 0.3}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              {NOTES.map(([s, l, r], i) => {
                const playing = step >= s && step < s + l;
                const played = step >= s + l;
                return (
                  <rect
                    key={i}
                    x={s * W + 0.6}
                    y={r * H + 1.2}
                    width={l * W - 1.2}
                    height={H - 2.4}
                    rx={1.2}
                    fill={playing ? "#ff4d2d" : played ? "#9e3523" : "#3a3a3f"}
                    stroke={playing ? "#ffb4a6" : played ? "#ff4d2d" : "#55555c"}
                    strokeWidth={0.6}
                    vectorEffect="non-scaling-stroke"
                    style={{ transition: "fill 150ms, stroke 150ms" }}
                  />
                );
              })}
            </motion.svg>

            {/* Cabezal */}
            <motion.div
              style={{ left: reduce ? `${(step / STEPS) * 100}%` : headLeft }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-primary"
            >
              <span className="absolute -top-px -left-[4px] size-0 border-x-[4.5px] border-t-[6px] border-x-transparent border-t-primary" />
            </motion.div>
          </div>
        </div>

        {/* Velocity */}
        <div className="flex border-t border-border">
          <span className="data flex w-7 shrink-0 items-center justify-center border-r border-border text-[7px] text-muted-foreground">
            VEL
          </span>
          <svg viewBox={`0 0 ${STEPS * W} 24`} preserveAspectRatio="none" className="block h-6 flex-1">
            {NOTES.map(([s, , , v], i) => (
              <rect
                key={i}
                x={s * W + 0.5}
                y={24 - v * 20}
                width={2.4}
                height={v * 20}
                fill={step >= s ? "#ff4d2d" : "#55555c"}
                style={{ transition: "fill 150ms" }}
              />
            ))}
          </svg>
        </div>
      </motion.div>
    </div>
  );
}
