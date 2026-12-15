"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Headphones, MessageCircle, Send, Star, ListPlus } from "lucide-react";
import { useMemo } from "react";

import { LikePad } from "@/components/mute/like-pad";
import { PreviewBadge, useHoverPreview } from "@/components/player/hover-preview";
import { useAddToPlaylist } from "@/components/playlists/playlist-picker";
import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer, usePlayerTime, type PlayerTrack } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { rememberCover, SharedCover } from "@/components/tracks/shared-cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { formatNumber, formatStars, formatTime, isNew, priceLabel, timeAgo } from "@/lib/format";
import { shareLink } from "@/lib/share";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const BARS = 56;

/** Alturas de barra pseudoaleatorias pero fijas para cada tema. */
function barsFor(id: string) {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const out: number[] = [];
  for (let i = 0; i < BARS; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    const env = 0.55 + 0.45 * Math.sin((i / BARS) * Math.PI);
    out.push(Math.max(0.18, ((h % 1000) / 1000) * env));
  }
  return out;
}

/** Onda liviana (no baja el mp3): barras fijas según el id, que se pintan de naranja al avanzar. */
function MiniWave({ track, queue }: { track: PlayerTrack; queue?: PlayerTrack[] }) {
  const { current, playOrToggle, seek } = usePlayer();
  const { time, duration } = usePlayerTime();
  const isCurrent = current?.id === track.id;
  const progress = isCurrent && duration ? time / duration : 0;

  const bars = useMemo(() => barsFor(track.id), [track.id]);

  return (
    <button
      type="button"
      aria-label={isCurrent ? "Mover la reproducción" : `Reproducir ${track.title}`}
      className="flex h-10 flex-1 items-center gap-[2px]"
      onClick={(e) => {
        if (!isCurrent || !duration) return playOrToggle(track, queue);
        const r = e.currentTarget.getBoundingClientRect();
        seek(((e.clientX - r.left) / r.width) * duration);
      }}
    >
      {bars.map((b, i) => (
        <span
          key={i}
          className={cn("flex-1 rounded-[1px] transition-colors duration-150", i / BARS < progress ? "bg-primary" : "bg-wave")}
          style={{ height: `${b * 100}%` }}
        />
      ))}
    </button>
  );
}

/** Tema sin portada: en vez de un cuadrado vacío, una "tapa" tipográfica con su espectro. */
function NoCoverArt({ track }: { track: Track }) {
  const bars = useMemo(() => barsFor(track.id + "art").slice(0, 40), [track.id]);
  return (
    <div className="relative flex aspect-[16/10] w-full flex-col justify-between overflow-hidden bg-elevated p-5 lg:@feed:aspect-auto lg:@feed:size-[220px] lg:@feed:p-4">
      <div className="data flex items-center justify-between text-[10px] text-muted-foreground uppercase">
        <span>{track.style ?? "Beat"}</span>
        <span>
          {[track.bpm && `${track.bpm} BPM`, track.musical_key].filter(Boolean).join(" · ")}
        </span>
      </div>
      <p className="font-display-expanded line-clamp-2 text-[clamp(1.75rem,9vw,2.75rem)] leading-[0.95] lg:@feed:line-clamp-3 lg:@feed:text-[1.375rem] break-words">
        {track.title}
      </p>
      <div aria-hidden className="flex h-12 items-end gap-[3px] lg:@feed:h-8 lg:@feed:gap-[2px]">
        {bars.map((b, i) => (
          <span key={i} className={cn("flex-1 rounded-[1px]", i % 9 === 0 ? "bg-primary" : "bg-wave")} style={{ height: `${b * 100}%` }} />
        ))}
      </div>
    </div>
  );
}

/** Posteo de tema en el feed del inicio, estilo red social. */
export function FeedPost({
  track,
  queue,
  liked,
  onLike,
}: {
  track: Track;
  queue?: PlayerTrack[];
  liked: boolean;
  onLike: () => void;
}) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const { time } = usePlayerTime();
  const addToPlaylist = useAddToPlaylist();
  const pt = toPlayerTrack(track);
  rememberCover(track.id, pt.coverUrl); // para que la tapa viaje a la página del tema
  const preview = useHoverPreview(pt);
  const isCurrent = current?.id === track.id;
  const name = track.profile?.display_name || pt.username;
  const avatar = track.profile?.avatar_url;

  return (
    <motion.article
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "overflow-hidden rounded-lg border bg-card transition-colors lg:@feed:grid lg:@feed:grid-cols-[220px_minmax(0,1fr)] lg:@feed:grid-rows-[auto_auto_auto_1fr]",
        isCurrent ? "border-primary/50" : "border-border",
      )}
    >
      {/* Autor */}
      <header className="flex items-center gap-3 px-4 py-3 lg:@feed:col-start-2 lg:@feed:row-start-1 lg:@feed:pb-1">
        <Link href={`/u/${pt.username}`} className="flex min-w-0 flex-1 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-elevated text-sm font-semibold text-chip">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- fotos de Supabase Storage
              <img src={avatar} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              name.charAt(0).toUpperCase()
            )}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-[15px] font-semibold">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              @{pt.username} · {timeAgo(track.created_at)}
            </span>
          </span>
        </Link>
        <span className="flex shrink-0 items-center gap-1.5">
          {isNew(track.created_at) && <Tag className="border-signal/60 text-signal">Nuevo</Tag>}
          {track.style && <Tag>{track.style}</Tag>}
        </span>
      </header>

      {/* Portada */}
      <Link href={`/tema/${track.id}`} onPointerEnter={preview.onPointerEnter}
        onPointerLeave={preview.onPointerLeave}
        className="relative block border-y border-border lg:@feed:col-start-1 lg:@feed:row-span-4 lg:@feed:row-start-1 lg:@feed:h-[220px] lg:@feed:border-y-0 lg:@feed:border-r" aria-label={`Abrir ${track.title}`}>
        {pt.coverUrl ? (
          <SharedCover trackId={track.id}>
            <Cover src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-full rounded-none border-0 lg:@feed:size-[220px]" />
          </SharedCover>
        ) : (
          <NoCoverArt track={track} />
        )}
        <PreviewBadge active={preview.active} />
      </Link>

      {/* Reproductor */}
      <div className="flex items-center gap-3 px-4 pt-4 lg:@feed:col-start-2 lg:@feed:row-start-3 lg:@feed:pt-1">
        <PlayButton
          size="sm"
          playing={isCurrent && isPlaying}
          label={isCurrent && isPlaying ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
          onClick={() => playOrToggle(pt, queue)}
        />
        <MiniWave track={pt} queue={queue} />
        <span className="data w-10 shrink-0 text-right text-[11px] text-muted-foreground">
          {isCurrent ? formatTime(time) : "0:00"}
        </span>
      </div>

      {/* Acciones */}
      <div className="flex items-center gap-1 px-2 pt-2 lg:@feed:col-start-2 lg:@feed:row-start-4 lg:@feed:self-end lg:@feed:pt-0 lg:@feed:pb-1">
        <LikePad liked={liked} count={track.likes_count} onPress={onLike} size="sm" quiet />
        <Link
          href={`/tema/${track.id}#comentarios`}
          aria-label="Comentar"
          className="flex h-10 items-center rounded-md px-2 hover:bg-elevated"
        >
          <MessageCircle className="size-5" strokeWidth={1.5} />
        </Link>
        <button
          type="button"
          aria-label="Compartir"
          onClick={() => void shareLink(track.title, `/tema/${track.id}`)}
          className="flex h-10 items-center rounded-md px-2 hover:bg-elevated"
        >
          <Send className="size-5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label="Agregar a la cola o a una playlist"
          onClick={() => addToPlaylist(pt)}
          className="flex h-10 items-center rounded-md px-2 hover:bg-elevated"
        >
          <ListPlus className="size-5" strokeWidth={1.5} />
        </button>
        <div className="data ml-auto flex items-center gap-3 pr-2 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Headphones className="size-3.5" strokeWidth={1.5} /> {formatNumber(track.plays)}
          </span>
          <span className="flex items-center gap-1">
            <Star className="size-3.5" strokeWidth={1.5} /> {formatStars(track.avg_stars)}
          </span>
        </div>
      </div>

      {/* Texto */}
      <div className="flex flex-col gap-2.5 px-4 pt-1 pb-4 lg:@feed:col-start-2 lg:@feed:row-start-2 lg:@feed:flex-row lg:@feed:items-center lg:@feed:gap-3 lg:@feed:pt-0 lg:@feed:pb-1">
        <h3 className="flex min-w-0 items-center gap-2 text-subtitle font-semibold">
          {isCurrent && <Equalizer playing={isPlaying} />}
          <Link href={`/tema/${track.id}`} className="truncate hover:underline underline-offset-4">
            {track.title}
          </Link>
        </h3>
        <div className="flex flex-wrap gap-1.5 lg:@feed:shrink-0 lg:@feed:flex-nowrap">
          {track.mood && <Tag>{track.mood}</Tag>}
          {track.bpm && <Tag mono>{track.bpm} BPM</Tag>}
          {track.musical_key && <Tag mono>{track.musical_key}</Tag>}
          {track.price_ars != null && (
            <Tag mono className="border-primary/60 text-primary">
              {priceLabel(track)}
            </Tag>
          )}
        </div>
      </div>
    </motion.article>
  );
}
