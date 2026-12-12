"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Headphones, Heart, Plus } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { Eyebrow } from "@/components/mute/eyebrow";
import { SectionHeader } from "@/components/mute/section-header";
import { ChipButton } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { FeaturedTrack } from "@/components/tracks/featured-track";
import { PostCard } from "@/components/tracks/post-card";
import { EmptyState, ErrorState, TrackCardSkeleton } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, GENRES, mergeOptions } from "@/lib/format";
import { getCounts, getLatestTracks, getOpenPosts, getWeeklyRanking } from "@/lib/queries";
import type { Post, Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

type FeedItem = { type: "track"; item: Track } | { type: "post"; item: Post };

export default function HomePage() {
  const [genre, setGenre] = useState<string | null>(null);
  const { requireAccount } = useAccountGate();
  const { current, isPlaying, playOrToggle } = usePlayer();

  const counts = useAsync(getCounts, []);
  const latest = useAsync(() => getLatestTracks(40), []);
  const ranking = useAsync(() => getWeeklyRanking(5), []);
  const posts = useAsync(() => getOpenPosts(10), []);

  const genres = useMemo(
    () => mergeOptions(GENRES, (latest.data ?? []).map((t) => t.style ?? "").filter(Boolean)),
    [latest.data],
  );

  const tracks = useMemo(() => {
    const all = latest.data ?? [];
    return genre ? all.filter((t) => t.style?.toLowerCase() === genre.toLowerCase()) : all;
  }, [latest.data, genre]);

  const featured = useMemo(
    () => [...tracks].sort((a, b) => b.plays - a.plays || b.likes_count - a.likes_count)[0] ?? null,
    [tracks],
  );

  const queue = useMemo(() => tracks.map(toPlayerTrack), [tracks]);

  const feed = useMemo<FeedItem[]>(() => {
    const items: FeedItem[] = [
      ...tracks.map((t) => ({ type: "track" as const, item: t })),
      ...(genre ? [] : (posts.data ?? []).map((p) => ({ type: "post" as const, item: p }))),
    ];
    return items.sort((a, b) => b.item.created_at.localeCompare(a.item.created_at));
  }, [tracks, posts.data, genre]);

  return (
    <>
      <TopBar />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-section px-gutter pt-8 md:pt-14">
        {/* ---------- Portada ---------- */}
        <section className="flex flex-col gap-7">
          {counts.data ? (
            <Eyebrow className="self-start">
              <span className="whitespace-nowrap">{formatNumber(counts.data.tracks)} {counts.data.tracks === 1 ? "tema" : "temas"}</span>
              <span className="text-wave">·</span>
              <span className="whitespace-nowrap">{formatNumber(counts.data.profiles)} {counts.data.profiles === 1 ? "artista" : "artistas"}</span>
              <span className="hidden text-wave sm:inline">·</span>
              <span className="hidden whitespace-nowrap sm:inline">Gratis</span>
            </Eyebrow>
          ) : (
            <Skeleton className="h-[30px] w-52 bg-card" />
          )}

          <h1 className="font-display-expanded text-hero font-black">
            El under
            <br />
            <span className="relative inline-block text-primary">
              suena
              <span className="absolute inset-x-0 -bottom-1 h-[3px] bg-primary/60" aria-hidden />
            </span>{" "}
            acá
          </h1>

          <p className="max-w-xl text-lead text-muted-foreground">
            Subí tus beats, encontrá la voz que buscabas y recibí{" "}
            <strong className="font-semibold text-foreground">feedback real</strong> de la escena: mezcla, melodía y
            drums. <strong className="font-semibold text-foreground">Gratis</strong>, sin vueltas.
          </p>

          <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <span className="section-label">¿Tenés un beat guardado?</span>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button className="w-full sm:w-auto" onClick={() => requireAccount("subir")}>
                <Plus strokeWidth={2} /> Subí tu beat
              </Button>
              <Button variant="outline" className="w-full sm:w-auto" asChild>
                <a href="#novedades">
                  <Headphones strokeWidth={1.5} /> Escuchar sin cuenta
                </a>
              </Button>
            </div>
          </div>

          <div className="-mx-gutter flex gap-2 overflow-x-auto px-gutter scrollbar-none" role="group" aria-label="Filtrar por género">
            <ChipButton active={genre === null} onClick={() => setGenre(null)}>
              Todos
            </ChipButton>
            {genres.map((g) => (
              <ChipButton key={g} active={genre === g} onClick={() => setGenre(genre === g ? null : g)}>
                {g}
              </ChipButton>
            ))}
          </div>
        </section>

        {/* ---------- 01 · Lo más escuchado ---------- */}
        <section className="flex flex-col gap-8">
          <SectionHeader
            index="01"
            label={genre ? genre : "Ahora"}
            title={
              <>
                Lo más <span className="text-primary">escuchado</span>
              </>
            }
          />
          {latest.loading ? (
            <Skeleton className="h-72 rounded-lg bg-card" />
          ) : latest.error ? (
            <ErrorState message={latest.error} onRetry={latest.reload} />
          ) : featured ? (
            <FeaturedTrack track={featured} queue={queue} />
          ) : (
            <EmptyState title={`Todavía no hay temas de ${genre ?? "este género"}.`}>
              Podés ser el primero en subir uno.
            </EmptyState>
          )}
        </section>

        {/* ---------- 02 · Ranking de la semana ---------- */}
        <section className="flex flex-col gap-8">
          <SectionHeader
            index="02"
            label="Likes + plays · 7 días"
            title="Ranking"
            lead={
              <>
                Los temas que más se movieron esta semana.{" "}
                <strong className="font-semibold text-foreground">Escuchá, dale like</strong> y empujá a los tuyos.
              </>
            }
          />
          {ranking.loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 bg-card" />
              ))}
            </div>
          ) : ranking.error ? (
            <ErrorState message={ranking.error} onRetry={ranking.reload} />
          ) : ranking.data && ranking.data.length > 0 ? (
            <ol className="flex flex-col border-t border-border">
              {ranking.data.map(({ track, weekLikes }, i) => {
                const pt = toPlayerTrack(track);
                const rankQueue = ranking.data!.map((r) => toPlayerTrack(r.track));
                const playing = current?.id === track.id && isPlaying;
                return (
                  <li key={track.id} className="relative flex items-center gap-4 border-b border-border py-4">
                    <span
                      className={`font-display-expanded w-14 shrink-0 text-[2.5rem] leading-none ${i === 0 ? "text-primary" : "text-outline"}`}
                    >
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <Link href={`/tema/${track.id}`} className="truncate font-semibold after:absolute after:inset-0">
                        {track.title}
                      </Link>
                      <span className="truncate text-sm text-muted-foreground">
                        @{pt.username}
                        {track.style ? ` · ${track.style}` : ""}
                      </span>
                    </div>
                    <div className="data flex shrink-0 flex-col items-end gap-0.5 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1 text-chip">
                        <Headphones className="size-3" strokeWidth={1.5} /> {formatNumber(track.plays)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart className="size-3" strokeWidth={1.5} /> +{weekLikes}
                      </span>
                    </div>
                    <PlayButton
                      size="sm"
                      playing={playing}
                      label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
                      onClick={() => playOrToggle(pt, rankQueue)}
                    />
                  </li>
                );
              })}
            </ol>
          ) : (
            <EmptyState title="El ranking arranca con el primer like de la semana.">
              Escuchá algo y dale like a lo que te pegue.
            </EmptyState>
          )}
        </section>

        {/* ---------- 03 · Novedades ---------- */}
        <section id="novedades" className="flex scroll-mt-20 flex-col gap-8">
          <SectionHeader
            index="03"
            label="Temas y tablón"
            title="Novedades"
            action={
              <Link
                href="/tablon"
                className="section-label inline-flex items-center gap-1.5 text-chip underline-offset-4 hover:text-primary hover:underline"
              >
                Ver el tablón <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
              </Link>
            }
          />
          {latest.loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <TrackCardSkeleton key={i} />
              ))}
            </div>
          ) : latest.error ? (
            <ErrorState message={latest.error} onRetry={latest.reload} />
          ) : feed.length > 0 ? (
            <div className="flex flex-col gap-3">
              {feed.map((f, i) =>
                f.type === "track" ? (
                  <TrackCard key={f.item.id} track={f.item} queue={queue} index={i} />
                ) : (
                  <PostCard key={f.item.id} post={f.item} />
                ),
              )}
            </div>
          ) : (
            <EmptyState title="Nada por acá todavía." />
          )}
        </section>
      </main>
    </>
  );
}
