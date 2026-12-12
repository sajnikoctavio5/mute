"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { SkipForward } from "lucide-react";

import { Cover } from "@/components/tracks/cover";
import { PlayButton } from "@/components/player/play-button";
import { SeekBar } from "@/components/player/seek-bar";
import { usePlayer, usePlayerTime } from "@/components/player/player-provider";

/** Reproductor mini fijo abajo, encima de la barra de navegación. */
export function MiniPlayer() {
  const { current, isPlaying, toggle, next, hasNext, seek } = usePlayer();
  const { time, duration } = usePlayerTime();

  return (
    <AnimatePresence>
      {current && (
        <motion.div
          key="mini-player"
          initial={{ y: 24, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: 24, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-x-0 z-40 border-t border-border bg-card/95 backdrop-blur-md"
          style={{ bottom: "calc(var(--nav-h) + env(safe-area-inset-bottom))" }}
        >
          <div className="mx-auto flex max-w-3xl flex-col gap-0.5 px-3 pt-2.5 pb-1">
            <div className="flex items-center gap-3">
              <Link href={`/tema/${current.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                <Cover src={current.coverUrl} alt="" className="size-10 rounded-xs" iconSize="size-4" />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{current.title}</span>
                  <span className="truncate text-xs text-muted-foreground">@{current.username}</span>
                </div>
              </Link>
              <PlayButton size="sm" playing={isPlaying} onClick={toggle} />
              <button
                type="button"
                onClick={next}
                disabled={!hasNext}
                aria-label="Siguiente tema"
                className="flex size-9 items-center justify-center rounded-sm text-chip transition-colors hover:bg-elevated disabled:opacity-30"
              >
                <SkipForward className="size-[18px]" strokeWidth={1.5} />
              </button>
            </div>
            <SeekBar time={time} duration={duration} onSeek={seek} />
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
