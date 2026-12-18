"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Headphones, MessageCircle, Send, Star, ListPlus } from "lucide-react";
import { useMemo, useState } from "react";

import { LikePad } from "@/components/mute/like-pad";
import { PreviewBadge, useHoverPreview } from "@/components/player/hover-preview";
import { useAddToPlaylist } from "@/components/playlists/playlist-picker";
import { ShareSheet } from "@/components/social/share-sheet";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer, usePlayerTime, type PlayerTrack } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { rememberCover, SharedCover } from "@/components/tracks/shared-cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { formatNumber, formatStars, formatTime, isNew, priceLabel, timeAgo } from "@/lib/format";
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
    <div className="relative flex aspect-square w-full flex-col justify-between overflow-hidden rounded-md bg-elevated p-5 lg:@feed:aspect-auto lg:@feed:size-[200px] lg:@feed:p-4">
      <div className="data flex items-center justify-between text-[11px] text-muted-foreground">
        <span>{track.style ?? "Beat"}</span>
        <span>
          {[track.bpm && `${track.bpm} BPM`, track.musical_key].filter(Boolean).join(" · ")}
        </span>
      </div>
      <p className="font-display-expanded line-clamp-2 text-[clamp(2rem,11vw,3.25rem)] leading-[0.92] lg:@feed:line-clamp-3 lg:@feed:text-[1.375rem] break-words">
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
  const [shareOpen, setShareOpen] = useState(false);
  const [shareUsed, setShareUsed] = useState(false); // la hoja se monta recién al primer toque
  const pt = toPlayerTrack(track);
  rememberCover(track.id, pt.coverUrl); // para que la tapa viaje a la página del tema
  const preview = useHoverPreview(pt);
  const isCurrent = current?.id === track.id;
  const name = track.profile?.display_name || pt.username;
  const avatar = track.profile?.avatar_url;

  const slate = [track.style, track.mood, track.bpm && `${track.bpm} BPM`, track.musical_key].filter(Boolean).join(" · ");

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className="border-b border-border py-5 lg:@feed:grid lg:@feed:grid-cols-[200px_minmax(0,1fr)] lg:@feed:gap-x-6 lg:@feed:py-6"
    >
      {/* Autor */}
      <header className="flex items-center gap-2.5 pb-3 lg:@feed:col-start-2 lg:@feed:row-start-1">
        <Link href={`/u/${pt.username}`} className="flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elevated text-sm font-semibold text-chip">
            {avatar ? (
              // eslint-disable-next-line @next/next/no-img-element -- fotos de Supabase Storage
              <img src={avatar} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              name.charAt(0).toUpperCase()
            )}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              @{pt.username} · {timeAgo(track.created_at)}
            </span>
          </span>
        </Link>
        {isNew(track.created_at) && (
          <span className="data flex shrink-0 items-center gap-1.5 text-[11px] text-signal">
            <span className="size-1.5 rounded-full bg-signal" aria-hidden />
            nuevo
          </span>
        )}
      </header>

      {/* Portada */}
      <Link
        href={`/tema/${track.id}`}
        onPointerEnter={preview.onPointerEnter}
        onPointerLeave={preview.onPointerLeave}
        className="relative block overflow-hidden rounded-md lg:@feed:col-start-1 lg:@feed:row-span-4 lg:@feed:row-start-1 lg:@feed:size-[200px]"
        aria-label={`Abrir ${track.title}`}
      >
        {pt.coverUrl ? (
          <SharedCover trackId={track.id}>
            <Cover src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-full rounded-md border-0 lg:@feed:size-[200px]" />
          </SharedCover>
        ) : (
          <NoCoverArt track={track} />
        )}
        <PreviewBadge active={preview.active} />
      </Link>

      {/* Título y ficha */}
      <div className="flex min-w-0 flex-col pt-3.5 lg:@feed:col-start-2 lg:@feed:row-start-2 lg:@feed:pt-0">
        <h3 className="flex min-w-0 items-center gap-2 text-lg leading-snug font-semibold tracking-[-0.01em]">
          {isCurrent && <Equalizer playing={isPlaying} />}
          <Link href={`/tema/${track.id}`} className="truncate underline-offset-4 hover:underline">
            {track.title}
          </Link>
        </h3>
        {(slate || track.price_ars != null) && (
          <p className="data flex min-w-0 gap-2 text-xs text-muted-foreground">
            {slate && <span className="truncate">{slate}</span>}
            {track.price_ars != null && <span className="shrink-0 text-chip">{priceLabel(track)}</span>}
          </p>
        )}
      </div>

      {/* Reproductor */}
      <div className="flex items-center gap-3 pt-3.5 lg:@feed:col-start-2 lg:@feed:row-start-3">
        <PlayButton
          size="sm"
          className="size-10"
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
      <div className="-ml-2 flex items-center gap-1 pt-2 text-chip lg:@feed:col-start-2 lg:@feed:row-start-4 lg:@feed:self-end">
        <LikePad liked={liked} count={track.likes_count} onPress={onLike} size="sm" quiet />
        <Link
          href={`/tema/${track.id}#comentarios`}
          aria-label="Comentar"
          className="flex h-10 items-center rounded-md px-2 transition-colors hover:bg-elevated"
        >
          <MessageCircle className="size-5" strokeWidth={1.5} />
        </Link>
        <button
          type="button"
          aria-label="Compartir"
          onClick={() => {
            setShareUsed(true);
            setShareOpen(true);
          }}
          className="flex h-10 items-center rounded-md px-2 transition-colors hover:bg-elevated"
        >
          <Send className="size-5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label="Agregar a la cola o a una playlist"
          onClick={() => addToPlaylist(pt)}
          className="flex h-10 items-center rounded-md px-2 transition-colors hover:bg-elevated"
        >
          <ListPlus className="size-5" strokeWidth={1.5} />
        </button>
        <div className="data ml-auto flex items-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Headphones className="size-3.5" strokeWidth={1.5} /> {formatNumber(track.plays)}
          </span>
          {track.ratings_count > 0 && (
            <span className="flex items-center gap-1">
              <Star className="size-3.5" strokeWidth={1.5} /> {formatStars(track.avg_stars, track.ratings_count)}
            </span>
          )}
        </div>
      </div>
      {shareUsed && <ShareSheet track={track} open={shareOpen} onOpenChange={setShareOpen} />}
    </motion.article>
  );
}
