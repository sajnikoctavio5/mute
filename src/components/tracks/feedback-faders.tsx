"use client";

import { motion, useReducedMotion } from "framer-motion";

import type { Comment } from "@/lib/types";
import { cn } from "@/lib/utils";

const CHANNELS = [
  { key: "fb_mix", label: "Mezcla" },
  { key: "fb_melody", label: "Melodía" },
  { key: "fb_drums", label: "Drums" },
] as const;

/**
 * Resumen del feedback como una consola: un fader por aspecto (mezcla, melodía, drums) parado en el
 * promedio de los puntajes de 1 a 5 que dejaron en los comentarios.
 */
export function FeedbackFaders({ comments }: { comments: Comment[] }) {
  const reduce = useReducedMotion();
  const top = comments.filter((c) => !c.parent_id);
  const channels = CHANNELS.map(({ key, label }) => {
    const votes = top.map((c) => c[key]).filter((v): v is number => typeof v === "number");
    const avg = votes.length ? votes.reduce((a, b) => a + b, 0) / votes.length : null;
    return { key, label, avg, n: votes.length };
  });
  const people = top.filter((c) => CHANNELS.some(({ key }) => c[key] != null)).length;

  if (!people) {
    return (
      <p className="rounded-lg border border-dashed border-wave px-4 py-3 text-sm text-muted-foreground">
        Todavía nadie puntuó la mezcla, la melodía o los drums. Cuando comenten con puntaje, acá vas a ver el promedio en
        faders.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <span className="section-label">Resumen del feedback</span>
        <span className="data text-[11px] text-muted-foreground">
          {people} {people === 1 ? "persona" : "personas"}
        </span>
      </div>
      <div className="grid grid-cols-3 gap-3">
        {channels.map(({ key, label, avg, n }) => {
          const pos = avg == null ? 0 : (avg - 1) / 4; // 1 abajo, 5 arriba
          return (
            <div key={key} className="flex flex-col items-center gap-2" aria-label={`${label}: ${avg == null ? "sin votos" : `${avg.toFixed(1)} de 5`}`}>
              <span className={cn("data text-lg", avg != null && avg >= 4 ? "text-primary" : "text-foreground")}>
                {avg == null ? "–" : avg.toFixed(1)}
              </span>
              {/* Riel del fader con marcas de 1 a 5 */}
              <div className="relative h-32 w-10" aria-hidden>
                <div className="absolute inset-y-1 left-1/2 w-1 -translate-x-1/2 rounded-full bg-elevated" />
                {[0, 0.25, 0.5, 0.75, 1].map((m) => (
                  <span key={m} className="absolute left-0 h-px w-2 bg-wave" style={{ bottom: `calc(${m * 100}% * 0.86 + 7%)` }} />
                ))}
                {avg != null && (
                  <div
                    className="absolute inset-x-[calc(50%-2px)] bottom-[7%] w-1 rounded-full bg-primary/70"
                    style={{ height: `${pos * 86}%` }}
                  />
                )}
                <motion.div
                  className={cn(
                    "absolute left-1/2 h-5 w-9 -translate-x-1/2 rounded-sm border shadow-md",
                    avg == null ? "border-border bg-elevated" : "border-primary bg-background",
                  )}
                  initial={reduce ? false : { bottom: "0%" }}
                  animate={{ bottom: `calc(${pos * 86}% + 7% - 10px)` }}
                  transition={{ type: "spring", stiffness: 120, damping: 16 }}
                >
                  <span className="absolute inset-x-1.5 top-1/2 h-px -translate-y-1/2 bg-primary" />
                </motion.div>
              </div>
              <span className="section-label">{label}</span>
              <span className="data text-[10px] text-muted-foreground">{n ? `${n} ${n === 1 ? "voto" : "votos"}` : "sin votos"}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
