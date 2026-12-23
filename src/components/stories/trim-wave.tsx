"use client";

import { useMemo, useRef, type KeyboardEvent, type PointerEvent, type Ref } from "react";

import { barsBetween, type Wave } from "@/lib/audio-peaks";
import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

const BARS = 84;

/** Onda del tema entero con la ventana del fragmento: se arrastra con el dedo o se mueve con las flechas. */
export function TrimWave({
  wave,
  start,
  duration,
  onChange,
  playhead,
}: {
  wave: Wave;
  start: number;
  duration: number;
  onChange: (start: number) => void;
  /** Línea que marca por dónde va la escucha (la mueve quien la reproduce). */
  playhead?: Ref<HTMLSpanElement>;
}) {
  const bars = useMemo(() => barsBetween(wave, 0, wave.seconds, BARS), [wave]);
  const last = Math.max(0, wave.seconds - duration);
  const clamp = (s: number) => Math.round(Math.min(last, Math.max(0, s)) * 10) / 10;
  const box = useRef<HTMLDivElement>(null);
  /** Distancia entre el dedo y el comienzo de la ventana, en segundos. */
  const grab = useRef<number | null>(null);

  function secondsAt(e: PointerEvent) {
    const r = box.current!.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * wave.seconds;
  }

  function onPointerDown(e: PointerEvent) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const at = secondsAt(e);
    const inside = at >= start && at <= start + duration;
    grab.current = inside ? at - start : duration / 2;
    if (!inside) onChange(clamp(at - duration / 2));
  }

  function onKeyDown(e: KeyboardEvent) {
    const step = e.shiftKey ? 5 : 1;
    const to = { ArrowLeft: start - step, ArrowRight: start + step, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onChange(clamp(to));
  }

  const left = (start / wave.seconds) * 100;
  const width = Math.min(100, (duration / wave.seconds) * 100);
  return (
    <div
      ref={box}
      role="slider"
      tabIndex={0}
      aria-label="Desde dónde arranca el fragmento"
      aria-valuemin={0}
      aria-valuemax={Math.round(last)}
      aria-valuenow={Math.round(start)}
      aria-valuetext={`De ${formatTime(start)} a ${formatTime(start + duration)}`}
      className="relative flex h-24 w-full cursor-grab touch-none items-center gap-[2px] rounded-md select-none active:cursor-grabbing"
      onPointerDown={onPointerDown}
      onPointerMove={(e) => grab.current !== null && onChange(clamp(secondsAt(e) - grab.current))}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
      onKeyDown={onKeyDown}
    >
      {bars.map((b, i) => {
        const at = ((i + 0.5) / BARS) * 100;
        return (
          <span
            key={i}
            className={cn("relative z-10 flex-1 rounded-full", at >= left && at <= left + width ? "bg-chip" : "bg-wave")}
            style={{ height: `${Math.max(4, b * 0.72)}%` }}
          />
        );
      })}
      <span className="absolute inset-y-0 rounded-sm bg-raised outline-2 outline-chip" style={{ left: `${left}%`, width: `${width}%` }}>
        <span ref={playhead} className="absolute inset-y-0 left-0 z-20 w-0.5 bg-primary" />
      </span>
    </div>
  );
}
