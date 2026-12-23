"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Headphones, Heart, Star } from "lucide-react";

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
  rememberCover(track.id, track.title, pt.coverUrl); // para que la tapa viaje a la página del tema
  const preview = useHoverPreview(pt);
  const isCurrent = current?.id === track.id;

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, ease, delay: Math.min(index, 6) * 0.05 }}
      className={cn(
        "group relative -mx-2 flex items-center gap-3.5 rounded-md p-2 transition-colors duration-150",
        isCurrent ? "bg-card" : "hover:bg-card",
      )}
    >
      <div className="relative shrink-0" onPointerEnter={preview.onPointerEnter} onPointerLeave={preview.onPointerLeave}>
        <SharedCover trackId={track.id}>
          <Cover id={track.id} title={track.title} src={pt.coverUrl} alt={`Portada de ${track.title}`} className="size-16 rounded-sm" />
        </SharedCover>
        {preview.active && (
          <span aria-hidden className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-sm bg-background/60">
            <Equalizer playing />
          </span>
        )}
      </div>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h3 className="flex items-center gap-2 truncate text-sm leading-tight font-semibold">
            {isCurrent && <Equalizer playing={isPlaying} />}
            <Link href={`/tema/${track.id}`} className="truncate after:absolute after:inset-0 after:rounded-lg">
              {track.title}
            </Link>
          </h3>
          <span className="truncate text-sm text-muted-foreground">@{pt.username}</span>
        </div>

        <div className="data flex items-center gap-3 truncate text-xs text-muted-foreground">
          {[track.style, track.bpm && `${track.bpm} BPM`, track.musical_key].filter(Boolean).length > 0 && (
            <span className="truncate text-chip">{[track.style, track.bpm && `${track.bpm} BPM`, track.musical_key].filter(Boolean).join(" · ")}</span>
          )}
          {track.price_ars != null && <span className="shrink-0 text-chip">{priceLabel(track)}</span>}
          <span className="flex items-center gap-1">
            <Headphones className="size-3" strokeWidth={1.5} /> {formatNumber(track.plays)}
          </span>
          <span className="flex items-center gap-1">
            <Heart className="size-3" strokeWidth={1.5} /> {formatNumber(track.likes_count)}
          </span>
          {track.ratings_count > 0 && (
            <span className="flex items-center gap-1">
              <Star className="size-3" strokeWidth={1.5} /> {formatStars(track.avg_stars, track.ratings_count)}
            </span>
          )}
        </div>
      </div>

      <PlayButton
        size="sm"
        className={cn("self-center", !isCurrent && "bg-elevated hover:bg-primary group-hover:bg-primary")}
        playing={isCurrent && isPlaying}
        label={isCurrent && isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
        onClick={() => playOrToggle(pt, queue)}
      />
    </motion.article>
  );
}
