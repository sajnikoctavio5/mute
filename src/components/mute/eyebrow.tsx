import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

/**
 * Cápsula chica con borde fino y texto mono, para datos de contexto arriba de un título
 * (ej.: "1.284 TEMAS · 312 PRODUCTORES"). Lleva el cuadradito naranja del logo.
 */
export function Eyebrow({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "section-label inline-flex items-center gap-2.5 rounded-md border border-line bg-card/60 px-3 py-2 text-chip/80",
        className,
      )}
    >
      <span className="size-1.5 shrink-0 rounded-[1px] bg-primary" aria-hidden />
      {children}
    </span>
  );
}

/** Etiqueta con borde que va arriba de un título de sección (ej.: "ESTA SEMANA"). */
export function LabelChip({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        "section-label inline-flex items-center rounded-xs border border-line bg-elevated px-2.5 py-1.5 text-chip/90",
        className,
      )}
    >
      {children}
    </span>
  );
}
