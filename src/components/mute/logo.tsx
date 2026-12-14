"use client";

import { motion } from "framer-motion";

import { usePlayer } from "@/components/player/player-provider";
import { cn } from "@/lib/utils";

/*
  Logotipo MUTE: la palabra en Archivo expandida + el cuadradito naranja.
  El cuadradito es una "tecla de mute" de consola: adentro tiene cuatro barras de nivel.
  Quieto muestra un medidor fijo; cuando suena un tema, las barras se mueven
  como el medidor de un canal.
*/

// Alturas (en unidades del viewBox 0–20) de cada barra mientras suena.
const LEVELS = [
  [4, 11, 6, 9, 4],
  [4, 7, 13, 8, 4],
  [4, 12, 8, 14, 4],
  [4, 8, 11, 6, 4],
];
// En silencio: un medidor quieto, bajito (la marca se lee igual en el ícono chiquito).
const IDLE = [5, 9, 12, 7];

/** La marca sola: tecla naranja con barras de nivel. */
export function LogoMark({ className, playing = false }: { className?: string; playing?: boolean }) {
  return (
    <svg viewBox="0 0 20 20" className={cn("size-[18px] shrink-0", className)} aria-hidden>
      <rect width="20" height="20" rx="3" fill="var(--primary)" />
      {LEVELS.map((seq, i) => {
        const x = 4.5 + i * 3.3;
        return (
          <motion.rect
            key={i}
            x={x}
            width="1.8"
            rx="0.6"
            fill="#fff"
            initial={false}
            animate={
              playing
                ? { height: seq, y: seq.map((h) => 10 - h / 2) }
                : { height: IDLE[i], y: 10 - IDLE[i] / 2 }
            }
            transition={
              playing
                ? { duration: 0.8 + i * 0.13, repeat: Infinity, ease: "easeInOut" }
                : { duration: 0.35, ease: "easeOut" }
            }
          />
        );
      })}
    </svg>
  );
}

/** Logo completo. Las barras se mueven solas cuando hay algo sonando en el reproductor. */
export function Logo({ className }: { className?: string }) {
  const { isPlaying } = usePlayer();
  return (
    <span className={cn("inline-flex items-center gap-2", className)} aria-label="MUTE">
      <span className="font-display-expanded text-xl leading-none font-black" aria-hidden>
        MUTE
      </span>
      <LogoMark playing={isPlaying} />
    </span>
  );
}

/**
 * Versión grande para firmar el final del feed: la palabra enorme en contorno,
 * con la tecla naranja encima de la E, y una línea de "señal" que se corta en silencio.
 */
export function LogoStamp({ className }: { className?: string }) {
  const { isPlaying } = usePlayer();
  return (
    <div className={cn("relative flex flex-col items-center gap-4 select-none", className)} aria-hidden>
      <div className="relative">
        <span className="font-display-expanded block text-[clamp(4rem,22vw,8.5rem)] leading-[0.82] font-black text-outline">
          MUTE
        </span>
        <LogoMark playing={isPlaying} className="absolute -top-3 -right-4 size-9 sm:-right-5 sm:size-11" />
      </div>
      <svg viewBox="0 0 240 16" className="h-4 w-56 text-wave" fill="none">
        <path
          d="M0 8h70l4-6 5 12 5-10 4 6h6M118 8h6l4-6 5 12 5-10 4 6h98"
          stroke="currentColor"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <rect x="100" y="6" width="4" height="4" fill="var(--primary)" />
      </svg>
    </div>
  );
}
