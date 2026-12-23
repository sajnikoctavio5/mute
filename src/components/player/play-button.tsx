"use client";

import type { MouseEvent } from "react";
import { Pause, Play } from "lucide-react";

import { cn } from "@/lib/utils";

/** Botón play: círculo naranja con triángulo blanco. */
export function PlayButton({
  playing = false,
  size = "md",
  className,
  label,
  onClick,
}: {
  playing?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  label?: string;
  onClick?: (e: MouseEvent<HTMLButtonElement>) => void;
}) {
  const dims = { sm: "size-9 [&_svg]:size-3.5", md: "size-11 [&_svg]:size-4", lg: "size-14 [&_svg]:size-5" }[size];
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label ?? (playing ? "Pausar" : "Reproducir")}
      aria-pressed={playing}
      className={cn(
        "relative z-10 flex shrink-0 items-center justify-center rounded-full bg-primary text-white transition-[background-color,transform] duration-150 hover:bg-primary-hover active:scale-95",
        dims,
        className,
      )}
    >
      {playing ? (
        <Pause className="fill-current" strokeWidth={0} />
      ) : (
        <Play className="translate-x-[1.5px] fill-current" strokeWidth={0} />
      )}
    </button>
  );
}
