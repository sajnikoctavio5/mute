"use client";

import { useState } from "react";
import { Slider as SliderPrimitive } from "radix-ui";

import { formatTime } from "@/lib/format";
import { cn } from "@/lib/utils";

/**
 * Barra de avance arrastrable con el dedo. Mientras arrastrás, la bolita crece y se pone naranja;
 * el salto se hace al soltar (así no corta el audio a cada milímetro).
 */
export function SeekBar({
  time,
  duration,
  onSeek,
  className,
}: {
  time: number;
  duration: number;
  onSeek: (seconds: number) => void;
  className?: string;
}) {
  const [dragValue, setDragValue] = useState<number | null>(null);
  const dragging = dragValue !== null;
  const shown = dragging ? dragValue : time;
  const max = duration > 0 ? duration : 1;

  return (
    <div className={cn("flex items-center gap-3", className)}>
      <span className="data w-10 shrink-0 text-[11px] text-muted-foreground">{formatTime(shown)}</span>
      <SliderPrimitive.Root
        className="group relative flex h-6 flex-1 touch-none items-center select-none"
        min={0}
        max={max}
        step={0.1}
        value={[Math.min(shown, max)]}
        disabled={duration <= 0}
        onValueChange={([v]) => setDragValue(v)}
        onValueCommit={([v]) => {
          onSeek(v);
          setDragValue(null);
        }}
        aria-label="Avance del tema"
        data-dragging={dragging}
      >
        <SliderPrimitive.Track className="relative h-[3px] grow overflow-hidden rounded-full bg-wave">
          <SliderPrimitive.Range className="absolute h-full bg-chip group-data-[dragging=true]:bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb
          className={cn(
            "block rounded-full transition-[width,height,background-color] duration-150 outline-none after:absolute after:-inset-3 focus-visible:ring-2 focus-visible:ring-ring",
            dragging ? "size-4 bg-primary" : "size-2.5 bg-foreground",
          )}
        />
      </SliderPrimitive.Root>
      <span className="data w-10 shrink-0 text-right text-[11px] text-muted-foreground">{formatTime(duration)}</span>
    </div>
  );
}
