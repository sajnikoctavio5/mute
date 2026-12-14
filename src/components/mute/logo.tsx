"use client";

import { motion, useReducedMotion } from "framer-motion";

import { usePlayer } from "@/components/player/player-provider";
import {
  BRAND,
  MARK_BARS,
  MARK_BARS_COMPACT,
  MARK_H,
  MARK_LINE,
  MARK_LINE_COMPACT,
  MARK_W,
  MARK_W_COMPACT,
  toneColor,
} from "@/lib/brand";
import { cn } from "@/lib/utils";

/*
  Logotipo MUTE, dirección B: "la onda que se corta".
  Una onda de barras que se apaga y termina en una línea plana naranja antes de la palabra.
  Cuando suena un tema, las barras se mueven como un medidor; la línea plana nunca se mueve:
  el silencio es el logo. Respeta "reducir movimiento".
*/

/** La marca sola (onda + corte). `compact` usa menos barras para tamaños chicos. */
export function LogoMark({
  className,
  playing = false,
  compact = false,
}: {
  className?: string;
  playing?: boolean;
  compact?: boolean;
}) {
  const reduce = useReducedMotion();
  const bars = compact ? MARK_BARS_COMPACT : MARK_BARS;
  const line = compact ? MARK_LINE_COMPACT : MARK_LINE;
  const width = compact ? MARK_W_COMPACT : MARK_W;
  const animate = playing && !reduce;
  const mid = MARK_H / 2;

  return (
    <svg viewBox={`0 0 ${width} ${MARK_H}`} className={cn("h-7 w-auto shrink-0", className)} aria-hidden>
      {bars.map((b, i) => {
        const moves = animate && b.tone !== "gris";
        return (
          <motion.rect
            key={i}
            x={b.x}
            y={mid - b.h / 2}
            width={b.w}
            height={b.h}
            fill={toneColor(b.tone)}
            style={{ transformBox: "fill-box", transformOrigin: "center" }}
            initial={false}
            animate={moves ? { scaleY: [1, 0.55 + ((i * 37) % 40) / 100, 1, 0.7, 1] } : { scaleY: 1 }}
            transition={
              moves
                ? { duration: 0.9 + (i % 4) * 0.17, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.3, ease: "easeOut" }
            }
          />
        );
      })}
      <rect x={line.x1} y={mid - line.thickness / 2} width={line.x2 - line.x1} height={line.thickness} fill={BRAND.naranja} />
    </svg>
  );
}

/** Logo completo: la onda que se corta + la palabra. Se mueve cuando hay algo sonando. */
export function Logo({ className }: { className?: string }) {
  const { isPlaying } = usePlayer();
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} aria-label="MUTE">
      <LogoMark playing={isPlaying} className="h-7" />
      <span className="font-display-expanded text-xl leading-none font-black" aria-hidden>
        MUTE
      </span>
    </span>
  );
}

/** Versión grande para firmar el final del feed: marca, palabra y lema, como en el boceto B. */
export function LogoStamp({ className }: { className?: string }) {
  const { isPlaying } = usePlayer();
  return (
    <div
      className={cn("flex flex-col items-center text-[clamp(2.25rem,11vw,4.75rem)] select-none", className)}
      aria-hidden
    >
      <div className="flex items-center gap-[0.18em]">
        <LogoMark playing={isPlaying} className="h-[1.45em]" />
        <span className="font-display-expanded leading-none font-black">MUTE</span>
      </div>
      <span className="data mt-[0.35em] self-end text-[11px] tracking-[0.35em] text-muted-foreground uppercase sm:text-xs">
        {BRAND.lema}
      </span>
    </div>
  );
}
