"use client";

import { formatNumber } from "@/lib/format";
import { getRespect } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/**
 * Bloque RESPETO del perfil, tipo panel de sinte: cuántos feedbacks dio la persona
 * (uno por tema ajeno) y 3 LEDs hacia el próximo empujón en Nuevos.
 * Si la base todavía no tiene la migración de Respeto, no muestra nada.
 */
export function RespectBlock({ userId, isMe }: { userId: string; isMe: boolean }) {
  const respect = useAsync(() => getRespect(userId), [userId]);
  const r = respect.data;
  if (!r) return null;

  const ready = r.towardBoost >= 3;
  const hint = isMe
    ? ready
      ? "Tu próximo tema sale con empujón en Nuevos"
      : `${3 - r.towardBoost} feedback${3 - r.towardBoost === 1 ? "" : "s"} más y tu próximo tema sale con empujón`
    : "Feedback dado en temas de otros";

  return (
    <div className="flex items-center gap-4 border-y border-border py-2.5 sm:max-w-lg">
      <div className="flex flex-col gap-0.5">
        <span className="panel-label text-muted-foreground">Respeto</span>
        <span className="data text-xl leading-none font-semibold">{formatNumber(r.total)}</span>
      </div>
      <p className="min-w-0 flex-1 text-[13px] leading-snug text-muted-foreground">{hint}</p>
      <div className="flex flex-col items-end gap-1" aria-label={`${r.towardBoost} de 3 hacia el próximo empujón`} role="img">
        <div className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={cn("size-2 rounded-[1px] transition-colors", i < r.towardBoost ? "bg-primary" : "bg-elevated")}
            />
          ))}
        </div>
        <span className="panel-label text-muted-foreground">Empujón</span>
      </div>
    </div>
  );
}
