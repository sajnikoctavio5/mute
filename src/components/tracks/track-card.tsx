"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Headphones, Heart, Star } from "lucide-react";

import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer, type PlayerTrack } from "@/components/player/player-provider";
import { useHoverPreview } from "@/components/player/hover-preview";
import { Cover } from "@/components/tracks/cover";
import { rememberCover, SharedCover } from "@/components/tracks/shared-cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { formatNumber, priceLabel, formatStars } from "@/lib/format";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Tarjeta de beat con animaciones sutiles (framer-motion):
 * entra subiendo un poquito al aparecer en pantalla, se eleva 2 px al pasar el mouse
 * y se achica apenas al tocarla. Toda la tarjeta lleva al tema; el play reproduce sin salir.
 */
export function TrackCard({
  track,
  queue,
  index = 0,
}: {
  track: Track;
  queue?: PlayerTrack[];
  index?: number;
}) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const pt = toPlayerTrack(track);
  rememberCover(track.id, pt.coverUrl); // para que la tapa viaje a la página del tema
  const preview = useHoverPreview(pt);
  const isCurrent = current?.id === track.id;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, ease, delay: Math.min(index, 6) * 0.05 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.985 }}
      className={cn(
        "group relative flex gap-4 rounded-lg border bg-card p-3.5 transition-colors duration-200",
        isCurrent ? "border-primary/50" : "border-border hover:border-wave",
      )}
    >
      <div className="relative shrink-0" onPointerEnter={preview.onPointerEnter} onPointerLeave={preview.onPointerLeave}>
        <SharedCover trackId={track.id}>
          <Cover src={pt.coverUrl} alt={`Portada de ${track.title}`} className="size-[76px] rounded-sm" />
        </SharedCover>
        {preview.active && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-sm bg-background/60">
            <Equalizer playing />
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2 py-0.5">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex items-center gap-2 truncate text-[15px] leading-tight font-semibold">
            {isCurrent && <Equalizer playing={isPlaying} />}
            <Link href={`/tema/${track.id}`} className="truncate after:absolute after:inset-0 after:rounded-lg">
              {track.title}
            </Link>
          </h3>
          <span className="truncate text-[13px] text-muted-foreground">@{pt.username}</span>
        </div>

        <div className="flex items-center gap-1.5 overflow-hidden">
          {track.style && <Tag>{track.style}</Tag>}
          {track.bpm && <Tag mono>{track.bpm} BPM</Tag>}
          {track.musical_key && <Tag mono className="hidden min-[380px]:inline-flex">{track.musical_key}</Tag>}
          {track.price_ars != null && (
            <Tag mono className="border-primary/60 text-primary">
              {priceLabel(track)}
            </Tag>
          )}
        </div>

        <div className="data flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Headphones className="size-3" strokeWidth={1.5} /> {formatNumber(track.plays)}
          </span>
          <span className="flex items-center gap-1">
            <Heart className="size-3" strokeWidth={1.5} /> {formatNumber(track.likes_count)}
          </span>
          <span className="flex items-center gap-1">
            <Star className="size-3" strokeWidth={1.5} /> {formatStars(track.avg_stars)}
          </span>
        </div>
      </div>

      <PlayButton
        size="sm"
        className="self-center"
        playing={isCurrent && isPlaying}
        label={isCurrent && isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
        onClick={() => playOrToggle(pt, queue)}
      />
    </motion.article>
  );
}
