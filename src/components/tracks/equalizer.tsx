"use client";

import { motion } from "framer-motion";

import { cn } from "@/lib/utils";

/** Tres barritas naranjas que se mueven mientras el tema suena (detalle tipo DAW). */
export function Equalizer({ playing, className }: { playing: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex h-3 items-end gap-[2px]", className)} aria-hidden>
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-[3px] rounded-[1px] bg-primary"
          initial={{ height: "35%" }}
          animate={playing ? { height: ["35%", "100%", "55%", "85%", "35%"] } : { height: "35%" }}
          transition={playing ? { duration: 0.9 + i * 0.15, repeat: Infinity, ease: "easeInOut" } : { duration: 0.2 }}
        />
      ))}
    </span>
  );
}
