"use client";

import { cn } from "@/lib/utils";

/**
 * Barra de "render" como la de un DAW al exportar: nombre del archivo, etapa, barra por bloques y el
 * porcentaje en mono. `progress` va de 0 a 1.
 */
export function RenderBar({ fileName, stage, progress, className }: { fileName: string; stage: string; progress: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, progress)) * 100;
  const blocks = 32;
  const lit = Math.round((pct / 100) * blocks);
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      aria-label={`${stage} ${Math.round(pct)} por ciento`}
      className={cn("data flex flex-col gap-2 rounded-md border border-primary/60 bg-background p-3 text-[11px]", className)}
    >
      <div className="flex items-center justify-between gap-3 text-muted-foreground">
        <span className="truncate uppercase tracking-[0.18em]">
          <span className="text-primary">●</span> {stage}
        </span>
        <span className="shrink-0 text-sm text-foreground tabular-nums">{pct.toFixed(1).padStart(5, " ")} %</span>
      </div>
      <div className="flex h-3 gap-[2px]" aria-hidden>
        {Array.from({ length: blocks }, (_, i) => (
          <span
            key={i}
            className={cn("flex-1 rounded-[1px] transition-colors duration-150", i < lit ? "bg-primary" : "bg-elevated")}
          />
        ))}
      </div>
      <span className="truncate text-muted-foreground">{fileName}</span>
    </div>
  );
}
