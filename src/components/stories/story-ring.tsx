import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Anillo de una historia: un tramo por cada fragmento, crema si no lo escuchaste y apagado si ya lo viste.
 * Sin tramos no dibuja nada, pero ocupa el mismo lugar (así las filas quedan alineadas).
 */
export function StoryRing({ seen, className, children }: { seen: boolean[]; className?: string; children: ReactNode }) {
  const n = seen.length;
  // La circunferencia mide 100 (pathLength), así cada tramo es una cuenta simple.
  const gap = n > 1 ? Math.min(3, 40 / n) : 0;
  const arc = 100 / Math.max(1, n) - gap;
  return (
    <span className={cn("relative flex shrink-0 items-center justify-center rounded-full p-[5px]", className)}>
      {n > 0 && (
        <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden>
          {seen.map((s, i) => (
            <circle
              key={i}
              cx="50"
              cy="50"
              r="48"
              fill="none"
              pathLength={100}
              strokeWidth={3}
              strokeDasharray={`${arc} ${100 - arc}`}
              strokeDashoffset={-(i * (arc + gap) + gap / 2)}
              className={s ? "stroke-raised" : "stroke-chip"}
            />
          ))}
        </svg>
      )}
      {children}
    </span>
  );
}
