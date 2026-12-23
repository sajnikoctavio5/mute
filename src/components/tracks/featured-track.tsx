"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Headphones, Heart, Star } from "lucide-react";

import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { RealWaveform } from "@/components/player/real-waveform";
import { toPlayerTrack, usePlayer, usePlayerTime, type PlayerTrack } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { formatNumber, formatStars, formatTime } from "@/lib/format";
import type { Track } from "@/lib/types";

/** Tarjeta grande "Lo más escuchado", con la onda real del MP3. */
export function FeaturedTrack({ track, queue }: { track: Track; queue?: PlayerTrack[] }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const { time, duration } = usePlayerTime();
  const pt = toPlayerTrack(track);
  const isCurrent = current?.id === track.id;

  return (
    <motion.article
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="overflow-hidden rounded-lg border border-border bg-card"
    >
      <div className="relative flex gap-4 p-4 sm:p-5">
        <Cover id={track.id} title={track.title} src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-24 sm:w-28" />
        <div className="flex min-w-0 flex-col justify-between gap-2">
          <div className="flex flex-col gap-1">
            <h3 className="truncate text-subtitle font-semibold">
              <Link href={`/tema/${track.id}`} className="after:absolute after:inset-0">
                {track.title}
              </Link>
            </h3>
            <span className="text-sm text-muted-foreground">@{pt.username}</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {track.style && <Tag>{track.style}</Tag>}
            {track.mood && <Tag>{track.mood}</Tag>}
            {track.bpm && <Tag mono>{track.bpm} BPM</Tag>}
            {track.musical_key && <Tag mono>{track.musical_key}</Tag>}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-4 border-t border-border px-4 py-4 sm:px-5">
        <PlayButton playing={isCurrent && isPlaying} onClick={() => playOrToggle(pt, queue)} />
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <RealWaveform track={pt} queue={queue} height={44} />
          <div className="data flex justify-between text-xs text-muted-foreground">
            <span>{isCurrent ? formatTime(time) : "00:00"}</span>
            <span>{isCurrent && duration ? formatTime(duration) : "—"}</span>
          </div>
        </div>
      </div>

      <dl className="grid grid-cols-3 border-t border-border">
        {[
          { icon: Headphones, label: "Plays", value: formatNumber(track.plays) },
          { icon: Heart, label: "Likes", value: formatNumber(track.likes_count) },
          { icon: Star, label: "Puntaje", value: formatStars(track.avg_stars, track.ratings_count) },
        ].map(({ icon: Icon, label, value }, i) => (
          <div key={label} className={`flex flex-col gap-1.5 px-4 py-3.5 sm:px-5 ${i > 0 ? "border-l border-border" : ""}`}>
            <dt className="section-label flex items-center gap-1.5">
              <Icon className="size-3" strokeWidth={1.5} />
              {label}
            </dt>
            <dd className="data text-base font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </motion.article>
  );
}
