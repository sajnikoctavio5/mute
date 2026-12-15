"use client";

import { useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Heart } from "lucide-react";

import { formatNumber } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { cn } from "@/lib/utils";

/**
 * Like como pad de MPC: al tocarlo se hunde, se prende en naranja con un destello y queda iluminado
 * mientras el like esté puesto. En Android vibra cortito.
 */
export function LikePad({
  liked,
  count,
  onPress,
  size = "md",
  quiet = false,
  className,
}: {
  liked: boolean;
  count: number;
  onPress: () => void;
  size?: "sm" | "md";
  /** Sin borde mientras está apagado (para el feed). */
  quiet?: boolean;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const [hits, setHits] = useState(0);

  return (
    <motion.button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? "Sacar like" : "Dar like"}
      whileTap={reduce ? undefined : { scale: 0.92, y: 1 }}
      transition={{ type: "spring", stiffness: 700, damping: 22 }}
      onClick={() => {
        if (!liked) {
          setHits((h) => h + 1);
          haptic(12);
        }
        onPress();
      }}
      className={cn(
        "relative isolate flex items-center gap-1.5 overflow-hidden rounded-md border font-medium transition-[background-color,border-color,box-shadow,color] duration-300",
        size === "sm" ? "h-10 px-2.5 text-sm" : "h-11 px-4 text-sm",
        liked
          ? "border-primary bg-primary/15 text-primary shadow-[0_0_18px_-4px_var(--primary),inset_0_0_10px_-4px_var(--primary)]"
          : quiet
            ? "border-transparent bg-transparent hover:bg-elevated"
            : "border-border bg-card text-chip hover:border-wave hover:bg-elevated",
        className,
      )}
    >
      {/* Destello del golpe: el pad se prende entero y se apaga hasta quedar iluminado */}
      {hits > 0 && !reduce && (
        <motion.span
          key={hits}
          aria-hidden
          className="absolute inset-0 -z-10 bg-primary"
          initial={{ opacity: 0.85 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.45, ease: "easeOut" }}
        />
      )}
      <Heart className={cn(size === "sm" ? "size-5" : "size-4", liked && "fill-primary")} strokeWidth={1.5} />
      <span className="data text-xs">{formatNumber(count)}</span>
    </motion.button>
  );
}
