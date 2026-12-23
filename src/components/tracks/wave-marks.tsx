"use client";

import { motion, useReducedMotion } from "framer-motion";

import { usePlayerTime } from "@/components/player/player-provider";
import { formatTime } from "@/lib/format";
import type { Comment } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Alto de la fila de marcas que va arriba de la onda. */
export const MARKS_ROW = 22;

/**
 * Comentarios marcados en la onda: un puntito con la inicial de quien comentó, en el segundo que marcó.
 * Se encienden en naranja cuando el tema pasa por ahí. Al tocarlos, el tema salta a ese segundo
 * y la pantalla baja al comentario.
 */
export function WaveMarks({
  comments,
  duration,
  isCurrent,
  onPick,
}: {
  comments: Comment[];
  duration: number;
  isCurrent: boolean;
  onPick: (c: Comment) => void;
}) {
  const { time } = usePlayerTime();
  const reduce = useReducedMotion();
  const marks = comments.filter(
    (c) =>
      c.at_seconds != null &&
      !c.parent_id &&
      duration > 0 &&
      c.at_seconds <= duration,
  );
  if (!marks.length) return null;

  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0"
      style={{ height: MARKS_ROW }}
      aria-label="Comentarios marcados en la onda"
    >
      {marks.map((c) => {
        const at = c.at_seconds as number;
        const left = Math.min(100, Math.max(0, (at / duration) * 100));
        const live = isCurrent && Math.abs(time - at) < 2;
        const who = c.author?.display_name || c.author?.username || "?";
        return (
          <div
            key={c.id}
            className="absolute top-0 flex -translate-x-1/2 flex-col items-center"
            style={{ left: `${left}%` }}
          >
            <motion.button
              type="button"
              onClick={() => onPick(c)}
              title={`${formatTime(at)} · @${c.author?.username ?? "anónimo"}: ${c.body}`}
              aria-label={`Comentario de @${c.author?.username ?? "anónimo"} en ${formatTime(at)}`}
              animate={live && !reduce ? { scale: [1, 1.18, 1] } : { scale: 1 }}
              transition={{ duration: 0.6 }}
              className={cn(
                "data pointer-events-auto flex size-[18px] items-center justify-center rounded-full border bg-card text-[9px] leading-none uppercase transition-colors",
                live
                  ? "border-primary text-primary"
                  : "border-muted-foreground/60 text-muted-foreground hover:border-chip hover:text-chip",
              )}
            >
              {who.charAt(0)}
            </motion.button>
          </div>
        );
      })}
    </div>
  );
}

/** Línea punteada que baja del puntito hasta la onda (se dibuja encima de la onda). */
export function WaveMarkLines({
  comments,
  duration,
}: {
  comments: Comment[];
  duration: number;
}) {
  if (duration <= 0) return null;
  return (
    <div className="pointer-events-none absolute inset-0" aria-hidden>
      {comments
        .filter(
          (c) =>
            c.at_seconds != null &&
            !c.parent_id &&
            (c.at_seconds as number) <= duration,
        )
        .map((c) => (
          <span
            key={c.id}
            className="absolute inset-y-0 border-l border-dashed border-muted-foreground/40"
            style={{ left: `${((c.at_seconds as number) / duration) * 100}%` }}
          />
        ))}
    </div>
  );
}

/** Chip naranja con el segundo marcado ("0:42"): al tocarlo, el tema salta ahí. */
export function TimeChip({
  seconds,
  onClick,
}: {
  seconds: number;
  onClick?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Escuchar desde ${formatTime(seconds)}`}
      className="data inline-flex h-6 items-center rounded-xs border border-primary/70 px-1.5 text-xs text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
    >
      {formatTime(seconds)}
    </button>
  );
}
