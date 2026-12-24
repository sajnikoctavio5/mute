"use client";

import Link from "next/link";
import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, ChevronLeft, ChevronRight, MessageCircle, Send, X } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { kindIcon } from "@/components/mute/studio-icons";
import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { formatNumber, timeAgo } from "@/lib/format";
import { shareLink } from "@/lib/share";
import { publicUrl } from "@/lib/supabase";
import type { Post, Track } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Qué busca el posteo. "otro" es un posteo común: no lleva etiqueta. */
export const kindLabel: Record<Post["kind"], string> = {
  cantante: "Busco cantante",
  beat: "Busco beat",
  colab: "Colaboración",
  otro: "Posteo",
};

/** Fotos del posteo: una sola, o una grilla de hasta cuatro. Al tocarlas se ven completas. */
function PostPhotos({ images, username }: { images: string[]; username: string }) {
  const [open, setOpen] = useState<number | null>(null);
  const urls = images.map((p) => publicUrl("covers", p)!);
  const n = urls.length;
  const label = (i: number) => (n > 1 ? `Foto ${i + 1} de ${n} de @${username}` : `Foto de @${username}`);
  const move = (step: number) => setOpen((i) => (i === null ? i : (i + step + n) % n));

  return (
    <>
      <div className={cn("relative z-10 grid gap-1 overflow-hidden rounded-md", n > 1 && "aspect-[4/3] grid-cols-2", n > 2 && "grid-rows-2")}>
        {urls.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setOpen(i)}
            aria-label={`Ver ${label(i).toLowerCase()} completa`}
            className={cn("min-h-0 bg-card focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", n === 1 && "aspect-[4/3]", n === 3 && i === 0 && "row-span-2")}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- fotos de Supabase Storage */}
            <img src={url} alt={label(i)} loading="lazy" className="size-full object-cover" />
          </button>
        ))}
      </div>

      <Dialog open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent
          showCloseButton={false}
          aria-describedby={undefined}
          className="max-w-[min(94vw,900px)] border-none bg-transparent p-0 shadow-none ring-0 sm:max-w-[min(94vw,900px)]"
          onKeyDown={(e) => {
            if (n < 2) return;
            if (e.key === "ArrowRight") move(1);
            if (e.key === "ArrowLeft") move(-1);
          }}
        >
          <DialogTitle className="sr-only">{open !== null ? label(open) : "Foto"}</DialogTitle>
          {open !== null && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={urls[open]} alt={label(open)} className="mx-auto max-h-[78dvh] w-auto max-w-full rounded-lg object-contain" />
          )}
          <div className="flex items-center justify-center gap-3">
            {n > 1 && (
              <Button variant="secondary" size="icon" aria-label="Foto anterior" onClick={() => move(-1)}>
                <ChevronLeft />
              </Button>
            )}
            <DialogClose asChild>
              <Button variant="secondary" size="icon" aria-label="Cerrar">
                <X />
              </Button>
            </DialogClose>
            {n > 1 && (
              <Button variant="secondary" size="icon" aria-label="Foto siguiente" onClick={() => move(1)}>
                <ChevronRight />
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

/** Tema adjunto: se escucha sin salir del feed. */
function AttachedTrack({ track }: { track: Track }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const pt = toPlayerTrack(track);
  const isCurrent = current?.id === track.id;
  const playing = isCurrent && isPlaying;
  return (
    <div className="relative z-10 flex items-center gap-3 rounded-md bg-card p-2 pr-3 transition-colors hover:bg-elevated">
      <Cover id={track.id} title={track.title} src={pt.coverUrl} alt="" className="size-12 rounded-sm" />
      <Link href={`/tema/${track.id}`} className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-center gap-2 text-sm font-semibold">
          {isCurrent && <Equalizer playing={isPlaying} />}
          <span className="truncate">{track.title}</span>
        </span>
        <span className="truncate text-xs text-muted-foreground">@{pt.username}</span>
      </Link>
      <PlayButton
        size="sm"
        playing={playing}
        label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
        onClick={() => playOrToggle(pt)}
      />
    </div>
  );
}

/**
 * Posteo de texto en Inicio, mezclado con los temas: autor, texto, fotos y tema adjunto.
 * En el feed toda la superficie lleva al detalle; con `full` (la pantalla del posteo) se ve el texto entero.
 */
export function PostCard({ post, full = false }: { post: Post; full?: boolean }) {
  const replies = post.replies?.[0]?.count ?? 0;
  const username = post.author?.username ?? "anónimo";
  const name = post.author?.display_name || username;
  const href = `/posteo/${post.id}`;
  const KindIcon = kindIcon[post.kind];
  const looking = post.kind !== "otro";
  const { session } = useAccountGate();
  const isMine = !!session && session.user.id === post.user_id;

  return (
    <motion.article
      initial={{ opacity: 0, y: 12 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={cn("relative flex flex-col gap-3", !full && "border-b border-border py-4 lg:py-6")}
    >
      <header className="flex items-center gap-2.5">
        <Link href={`/u/${username}`} className="relative z-10 flex min-w-0 flex-1 items-center gap-2.5">
          <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elevated text-sm font-semibold text-chip">
            {post.author?.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element -- fotos de Supabase Storage
              <img src={post.author.avatar_url} alt="" className="size-full object-cover" loading="lazy" />
            ) : (
              name.charAt(0).toUpperCase()
            )}
          </span>
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="truncate text-sm font-semibold">{name}</span>
            <span className="truncate text-xs text-muted-foreground">
              @{username} · {timeAgo(post.created_at)}
            </span>
          </span>
        </Link>
        {post.closed && <Tag className="h-6">Resuelto</Tag>}
      </header>

      {(looking || post.style) && (
        <div className="flex flex-wrap gap-1.5">
          {looking && (
            <Tag className="gap-1.5">
              <KindIcon className="size-3.5" /> {kindLabel[post.kind]}
            </Tag>
          )}
          {post.style && <Tag>{post.style}</Tag>}
        </div>
      )}

      {full ? (
        <p className="text-base leading-relaxed break-words whitespace-pre-line">{post.body}</p>
      ) : (
        <Link href={href} className="after:absolute after:inset-0">
          <p className="line-clamp-6 text-base leading-relaxed break-words whitespace-pre-line">{post.body}</p>
        </Link>
      )}

      {!!post.images?.length && <PostPhotos images={post.images} username={username} />}
      {post.track && <AttachedTrack track={post.track} />}

      {!full && (
        <div className="-ml-2 flex items-center gap-1 text-chip">
          <Link
            href={`${href}#respuestas`}
            aria-label={replies === 1 ? "1 respuesta" : `${replies} respuestas`}
            className="relative z-10 flex h-10 items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-elevated"
          >
            <MessageCircle className="size-5" strokeWidth={1.5} />
            {replies > 0 && <span className="data text-xs text-muted-foreground">{formatNumber(replies)}</span>}
          </Link>
          <button
            type="button"
            aria-label="Compartir"
            onClick={() => void shareLink(looking ? kindLabel[post.kind] : `Posteo de @${username}`, href)}
            className="relative z-10 flex h-10 items-center rounded-md px-2 transition-colors hover:bg-elevated"
          >
            <Send className="size-5" strokeWidth={1.5} />
          </button>
          {looking && !post.closed && !isMine && (
            <Link href={`${href}#respuestas`} className="relative z-10 ml-auto flex h-10 items-center gap-1 text-sm font-semibold text-foreground underline-offset-4 hover:underline">
              Postularme <ArrowUpRight className="size-4" strokeWidth={1.5} />
            </Link>
          )}
        </div>
      )}
    </motion.article>
  );
}
