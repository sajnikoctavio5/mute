"use client";

import { Star } from "lucide-react";

import { cn } from "@/lib/utils";

/** Fila de 5 estrellas tocables (calificación 0–5). */
export function StarsInput({
  value,
  onSelect,
  className,
}: {
  value: number;
  onSelect: (stars: number) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-1", className)} role="group" aria-label="Calificar de 1 a 5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          aria-label={`${n} ${n === 1 ? "estrella" : "estrellas"}`}
          onClick={() => onSelect(n)}
          className="flex size-9 items-center justify-center rounded-sm text-wave transition-colors hover:text-chip"
        >
          <Star
            className={cn("size-5", n <= Math.round(value) && "fill-primary text-primary")}
            strokeWidth={1.5}
          />
        </button>
      ))}
    </div>
  );
}
