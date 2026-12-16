"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "framer-motion";

import { currentLevel, getAudioElement } from "@/lib/audio-fx";
import { cn } from "@/lib/utils";

const SEGMENTS = 10;

/*
  Medidor de LEDs (L y R), como el de una consola o una caja de ritmos.
  Verde seco abajo, crema en el medio y naranja en el pico. Si el audio pasa por Web Audio lee el nivel real;
  si no, se mueve con el pulso del tema (BPM) para que se vea vivo. Escribe directo en el DOM, sin re-renderizar.
*/
export function VuMeter({
  playing,
  bpm,
  className,
}: {
  playing: boolean;
  bpm?: number | null;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const rows = [...el.querySelectorAll<HTMLElement>("[data-ch]")];
    const paint = (levels: number[]) =>
      rows.forEach((row, ch) => {
        const lit = Math.round(levels[ch] * SEGMENTS);
        [...row.children].forEach((seg, i) => ((seg as HTMLElement).dataset.on = i < lit ? "1" : ""));
      });
    if (!playing || reduce) {
      paint([0, 0]);
      return;
    }
    let frame = 0;
    const smooth = [0, 0];
    const tick = () => {
      frame = requestAnimationFrame(tick);
      const real = currentLevel();
      let target: number;
      if (real != null) target = Math.min(1, real * 1.4);
      else {
        const t = getAudioElement()?.currentTime ?? performance.now() / 1000;
        const beats = (t * (bpm || 96)) / 60;
        const phase = beats - Math.floor(beats);
        target = 0.45 + Math.exp(-phase * 4) * 0.45 + Math.random() * 0.08;
      }
      for (let c = 0; c < 2; c++) {
        const v = target * (c === 0 ? 1 : 0.92 + Math.random() * 0.08);
        smooth[c] = v > smooth[c] ? v : smooth[c] * 0.9 + v * 0.1;
      }
      paint(smooth);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, bpm, reduce]);

  return (
    <div ref={root} className={cn("flex flex-col gap-[3px]", className)} aria-hidden>
      {["L", "R"].map((ch) => (
        <div key={ch} className="flex items-center gap-1.5">
          <span className="panel-label w-2 text-[8px] leading-none">{ch}</span>
          <div data-ch={ch} className="flex gap-[2px]">
            {Array.from({ length: SEGMENTS }, (_, i) => (
              <span
                key={i}
                className={cn(
                  "h-[5px] w-[6px] rounded-[1px] bg-wave/60 transition-colors duration-75",
                  i < 6 ? "data-[on=1]:bg-signal" : i < 8 ? "data-[on=1]:bg-chip" : "data-[on=1]:bg-primary",
                )}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
