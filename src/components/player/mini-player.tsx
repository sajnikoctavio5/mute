"use client";

import Link from "next/link";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, ListMusic, ListPlus, MessageCircle, SkipBack, SkipForward } from "lucide-react";

import { Cover } from "@/components/tracks/cover";
import { PlayButton } from "@/components/player/play-button";
import { PlayerLikeButton } from "@/components/player/player-like-button";
import { SeekBar } from "@/components/player/seek-bar";
import { usePlayer, usePlayerTime } from "@/components/player/player-provider";
import { useQueuePanel } from "@/components/player/queue-panel";
import { QueueSheet } from "@/components/player/queue-sheet";
import { useAddToPlaylist } from "@/components/playlists/playlist-picker";
import { Knob } from "@/components/synth/knob";
import { VuMeter } from "@/components/synth/vu-meter";
import { getAudioElement } from "@/lib/audio-fx";
import { getMasterVolume, knownGain, setMasterVolume } from "@/lib/loudness-cache";
import { cn } from "@/lib/utils";

const iconBtn =
  "flex size-9 shrink-0 items-center justify-center rounded-sm text-chip transition-colors hover:bg-elevated disabled:opacity-30";

/**
 * Reproductor fijo abajo.
 * Celu: mini, encima de la barra de navegación.
 * Compu: barra de transporte de ancho entero (tipo DAW), con anterior/play/siguiente y la barra de tiempo al centro.
 */
export function MiniPlayer() {
  const { current, isPlaying, toggle, next, prev, hasNext, seek, upNext } = usePlayer();
  const { time, duration } = usePlayerTime();
  const addTo = useAddToPlaylist();
  const [queueOpen, setQueueOpen] = useState(false);
  const panel = useQueuePanel();
  const [volume, setVolume] = useState(getMasterVolume);
  const changeVolume = (v: number) => {
    setMasterVolume(v);
    setVolume(v);
    const audio = getAudioElement();
    if (audio && current) audio.volume = knownGain(current.id);
  };

  // Botones de la derecha: "+" (cola o playlist) y la cola, con cuántos temas vienen
  const extras = current && (
    <>
      <button type="button" onClick={() => addTo(current)} aria-label="Agregar a la cola o a una playlist" className={iconBtn}>
        <ListPlus className="size-[18px]" strokeWidth={1.5} />
      </button>
      <button
        type="button"
        // En la compu abre o cierra el panel de la derecha; en el celu, la hoja de abajo.
        onClick={() => (panel.isDesktop ? panel.toggle() : setQueueOpen(true))}
        aria-label={`${panel.visible ? "Ocultar" : "Ver"} la cola${upNext.length ? `, ${upNext.length} temas` : ""}`}
        aria-pressed={panel.isDesktop ? panel.visible : undefined}
        className={cn(iconBtn, "relative", panel.visible && "text-primary")}
      >
        <ListMusic className="size-[18px]" strokeWidth={1.5} />
        {upNext.length > 0 && (
          <span className="data absolute top-1 right-0.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-xs bg-primary px-0.5 text-[9px] leading-none text-white">
            {upNext.length > 9 ? "9+" : upNext.length}
          </span>
        )}
      </button>
    </>
  );

  return (
    <>
    <QueueSheet open={queueOpen} onOpenChange={setQueueOpen} />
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
          {/* ---------- Celu ---------- */}
          <div className="mx-auto flex max-w-3xl flex-col gap-0.5 px-3 pt-2.5 pb-1 lg:hidden">
            <div className="flex items-center gap-1">
              <Link href={`/tema/${current.id}`} className="mr-1 flex min-w-0 flex-1 items-center gap-3">
                <Cover src={current.coverUrl} alt="" className="size-10 rounded-xs" iconSize="size-4" />
                <div className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-semibold">{current.title}</span>
                  <span className="truncate text-xs text-muted-foreground">@{current.username}</span>
                </div>
              </Link>
              <PlayerLikeButton trackId={current.id} />
              <button type="button" onClick={prev} aria-label="Tema anterior" className={cn(iconBtn, "size-8")}>
                <SkipBack className="size-[17px]" strokeWidth={1.5} />
              </button>
              <PlayButton size="sm" playing={isPlaying} onClick={toggle} />
              <button type="button" onClick={next} disabled={!hasNext} aria-label="Siguiente tema" className={cn(iconBtn, "size-8")}>
                <SkipForward className="size-[17px]" strokeWidth={1.5} />
              </button>
              {extras}
            </div>
            <SeekBar time={time} duration={duration} onSeek={seek} />
          </div>

          {/* ---------- Compu ---------- */}
          <div className="hidden h-mini-player grid-cols-[minmax(0,1fr)_minmax(0,640px)_minmax(0,1fr)] items-center gap-6 px-6 lg:grid">
            <Link href={`/tema/${current.id}`} className="group flex min-w-0 items-center gap-3">
              <Cover src={current.coverUrl} alt="" className="size-14 shrink-0 rounded-sm" iconSize="size-5" />
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="truncate text-sm font-semibold group-hover:underline">{current.title}</span>
                <span className="truncate text-xs text-muted-foreground">@{current.username}</span>
              </div>
            </Link>

            <div className="flex flex-col items-center gap-0.5">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={prev}
                  aria-label="Tema anterior"
                  className="flex size-9 items-center justify-center rounded-sm text-chip transition-colors hover:bg-elevated"
                >
                  <SkipBack className="size-[18px]" strokeWidth={1.5} />
                </button>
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
              <SeekBar time={time} duration={duration} onSeek={seek} className="w-full" />
            </div>

            <div className="flex items-center justify-end gap-2">
              {/* Medidor y perilla de volumen, como el canal master de una consola */}
              <VuMeter playing={isPlaying} bpm={current.bpm} className="mr-1 hidden xl:flex" />
              <Knob value={volume} onChange={changeVolume} label="Vol" size={30} className="mr-2" />
              <PlayerLikeButton trackId={current.id} className="border border-border hover:border-wave" />
              {extras}
              <Link
                href={`/tema/${current.id}#comentarios`}
                className="inline-flex h-9 items-center gap-1.5 rounded-sm border border-border px-3 text-[13px] text-chip transition-colors hover:border-wave hover:bg-elevated"
              >
                <MessageCircle className="size-3.5" strokeWidth={1.5} /> Dar feedback
              </Link>
              <Link
                href={`/tema/${current.id}`}
                aria-label="Abrir el tema"
                className="flex size-9 items-center justify-center rounded-sm border border-border text-chip transition-colors hover:border-wave hover:bg-elevated"
              >
                <ArrowUpRight className="size-4" strokeWidth={1.5} />
              </Link>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
    </>
  );
}
