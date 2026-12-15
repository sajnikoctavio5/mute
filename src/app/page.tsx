"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Headphones, Heart, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { PianoRoll } from "@/components/decor/piano-roll";
import { SynthPanel } from "@/components/decor/synth-panel";
import { TopBar } from "@/components/layout/top-bar";
import { Eyebrow } from "@/components/mute/eyebrow";
import { LogoStamp } from "@/components/mute/logo";
import { ChipButton } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { FeedPost } from "@/components/tracks/feed-post";
import { kindIcon } from "@/components/mute/studio-icons";
import { kindLabel, PostCard } from "@/components/tracks/post-card";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyLikes, setLike } from "@/lib/actions";
import { emitLike, useLikeEvents } from "@/lib/like-events";
import { formatNumber, friendlyError, GENRES, mergeOptions, timeAgo } from "@/lib/format";
import { getCounts, getOpenPosts, getLatestTracks, getUsedStylesAndMoods, getWeeklyRanking } from "@/lib/queries";
import type { Post, Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const PAGE = 8;

type FeedItem =
  | { type: "track"; item: Track }
  | { type: "post"; item: Post }
  | { type: "ranking" }
  | { type: "synth" };

/**
 * Feed paginado: trae de a PAGE temas y pide más al llegar al final.
 * El componente que lo usa se monta de nuevo al cambiar de género (key), así arranca de cero.
 */
function useTrackFeed(style: string | null) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(true);
  const busy = useRef(false);
  const count = useRef(0);

  const fetchPage = useCallback(() => {
    busy.current = true;
    return getLatestTracks(PAGE, { offset: count.current, style })
      .then((page) => {
        setTracks((prev) => {
          const next = [...prev, ...page.filter((t) => !prev.some((p) => p.id === t.id))];
          count.current = next.length;
          return next;
        });
        setHasMore(page.length === PAGE);
      })
      .catch((err) => setError(friendlyError(err)))
      .finally(() => {
        setLoading(false);
        busy.current = false;
      });
  }, [style]);

  // Primera página.
  useEffect(() => {
    void fetchPage();
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (busy.current) return;
    setLoading(true);
    setError(null);
    void fetchPage();
  }, [fetchPage]);

  return { tracks, setTracks, loading, error, hasMore, loadMore };
}

type RankRow = Awaited<ReturnType<typeof getWeeklyRanking>>[number];

function HomeFeed({ genre, ranking, posts }: { genre: string | null; ranking: RankRow[] | null; posts: Post[] | null }) {
  const { requireAccount, session } = useAccountGate();
  const { current, isPlaying, playOrToggle } = usePlayer();
  const feed = useTrackFeed(genre);
  const [liked, setLiked] = useState<Set<string>>(new Set());

  const queue = useMemo(() => feed.tracks.map(toPlayerTrack), [feed.tracks]);

  // Likes propios de lo que está cargado.
  const uid = session?.user.id;
  const idsKey = feed.tracks.map((t) => t.id).join(",");
  useEffect(() => {
    if (!uid || !idsKey) return;
    let alive = true;
    void getMyLikes(idsKey.split(","), uid).then((s) => alive && setLiked(s));
    return () => {
      alive = false;
    };
  }, [uid, idsKey]);

  function applyLike(trackId: string, on: boolean) {
    setLiked((s) => {
      const n = new Set(s);
      if (on) n.add(trackId);
      else n.delete(trackId);
      return n;
    });
    feed.setTracks((list) =>
      list.map((t) => (t.id === trackId ? { ...t, likes_count: Math.max(0, t.likes_count + (on ? 1 : -1)) } : t)),
    );
  }

  // Like dado desde la barra de reproducción o la pantalla del tema: se refleja en el feed.
  useLikeEvents("feed", (e) => {
    if (liked.has(e.trackId) !== e.liked) applyLike(e.trackId, e.liked);
  });

  function toggleLike(track: Track) {
    requireAccount("like", () => {
      if (!uid) return;
      const next = !liked.has(track.id);
      applyLike(track.id, next);
      setLike(track.id, uid, next).then(
        () => emitLike({ trackId: track.id, liked: next, source: "feed" }),
        (err) => {
          applyLike(track.id, !next);
          toast.error(friendlyError(err));
        },
      );
    });
  }

  // Temas + posteos del tablón por fecha, con el ranking y el sinte intercalados.
  const items = useMemo<FeedItem[]>(() => {
    const oldest = feed.tracks.at(-1)?.created_at;
    const visiblePosts =
      genre || !posts ? [] : posts.filter((p) => !feed.hasMore || !oldest || p.created_at >= oldest);
    const list: FeedItem[] = [
      ...feed.tracks.map((t) => ({ type: "track" as const, item: t })),
      ...visiblePosts.map((p) => ({ type: "post" as const, item: p })),
    ].sort((a, b) => b.item.created_at.localeCompare(a.item.created_at));
    if (!genre && list.length) list.splice(Math.min(2, list.length), 0, { type: "ranking" });
    if (list.length) list.splice(Math.min(7, list.length), 0, { type: "synth" });
    return list;
  }, [feed.tracks, feed.hasMore, posts, genre]);

  // Scroll infinito.
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasMore, loading, error, loadMore } = feed;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || loading || error) return;
    const io = new IntersectionObserver((e) => e[0]?.isIntersecting && void loadMore(), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loading, error, loadMore]);

  return (
    <section className="mx-auto flex w-full max-w-xl flex-col gap-5 pt-5 pb-10 lg:max-w-[600px]">
          {feed.tracks.length === 0 && feed.loading ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className={cn("aspect-[4/5] w-full rounded-lg bg-card lg:aspect-auto lg:h-[222px]", i === 2 && "hidden lg:block")} />)
          ) : feed.tracks.length === 0 && feed.error ? (
            <ErrorState message={feed.error} onRetry={() => void feed.loadMore()} />
          ) : items.length === 0 ? (
            <EmptyState title={genre ? `Todavía no hay temas de ${genre}.` : "Todavía no hay temas."}>
              Podés ser el primero en subir uno.
            </EmptyState>
          ) : (
            items.map((f, i) => {
              if (f.type === "track")
                return (
                  <FeedPost
                    key={f.item.id}
                    track={f.item}
                    queue={queue}
                    liked={!!uid && liked.has(f.item.id)}
                    onLike={() => toggleLike(f.item)}
                  />
                );
              if (f.type === "post")
                // En compu los posteos del tablón van en la columna de la derecha.
                return (
                  <div key={`p-${f.item.id}`} className="lg:@wide:hidden">
                    <PostCard post={f.item} />
                  </div>
                );
              if (f.type === "synth")
                return (
                  <SynthPanel key="synth" className="my-4">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex flex-col gap-1.5">
                        <span className="section-label">Feedback</span>
                        <p className="text-subtitle font-semibold">Devoluciones que sirven para algo.</p>
                        <p className="text-sm text-muted-foreground">
                          Cada comentario puede puntuar la mezcla, la melodía y los drums del 1 al 5.
                        </p>
                      </div>
                      <Button className="shrink-0" asChild>
                        <Link href="/subir">
                          <Plus strokeWidth={2} /> Subí tu beat
                        </Link>
                      </Button>
                    </div>
                  </SynthPanel>
                );
              // Ranking de la semana (en compu va en la columna de la derecha)
              if (!ranking?.length) return null;
              const rankQueue = ranking.map((r) => toPlayerTrack(r.track));
              return (
                <section key={`ranking-${i}`} className="my-3 flex flex-col gap-3 lg:@wide:hidden">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-display-expanded text-lg">Ranking de la semana</h2>
                    <span className="section-label hidden sm:inline">Likes + plays</span>
                  </div>
                  <div className="-mx-gutter flex snap-x gap-3 overflow-x-auto px-gutter pb-1 scrollbar-none sm:mx-0 sm:px-0">
                    {ranking.map(({ track }, pos) => {
                      const pt = rankQueue[pos];
                      const playing = current?.id === track.id && isPlaying;
                      return (
                        <article key={track.id} className="relative flex w-36 shrink-0 snap-start flex-col gap-2">
                          <div className="relative">
                            <Cover src={pt.coverUrl} alt="" className="w-full" />
                            <span className="data absolute top-1.5 left-1.5 rounded-xs bg-background/85 px-1.5 py-0.5 text-[11px] text-chip">
                              #{pos + 1}
                            </span>
                            <PlayButton
                              size="sm"
                              className="absolute right-1.5 bottom-1.5 z-10"
                              playing={playing}
                              label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
                              onClick={() => playOrToggle(pt, rankQueue)}
                            />
                          </div>
                          <Link href={`/tema/${track.id}`} className="truncate text-sm font-semibold after:absolute after:inset-0">
                            {track.title}
                          </Link>
                          <span className="-mt-1.5 truncate text-xs text-muted-foreground">@{pt.username}</span>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })
          )}

          <div ref={sentinel} />
          {feed.tracks.length > 0 && feed.loading && (
            <div className="flex justify-center py-4 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" strokeWidth={1.5} />
            </div>
          )}
          {feed.tracks.length > 0 && feed.error && (
            <ErrorState message={feed.error} onRetry={() => void feed.loadMore()} />
          )}
          {feed.tracks.length > 0 && !feed.hasMore && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <LogoStamp className="mb-6" />
              <span className="section-label">Llegaste al final</span>
              <Link
                href="/tablon"
                className="inline-flex items-center gap-1.5 text-sm text-chip underline-offset-4 hover:text-primary hover:underline"
              >
                Mirá quién busca beat o voz en el tablón <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
              </Link>
            </div>
          )}
        </section>
  );
}

/** Columna derecha de Inicio, solo en compu: ranking de la semana y lo último del tablón. Queda fija al bajar. */
function SideColumn({ ranking, posts }: { ranking: RankRow[] | null; posts: Post[] | null }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const rankQueue = useMemo(() => (ranking ?? []).map((r) => toPlayerTrack(r.track)), [ranking]);
  const rows = (ranking ?? []).slice(0, 6);

  return (
    <aside
      className="sticky hidden flex-col gap-10 lg:@wide:flex"
      // Misma altura que la fila de géneros: los dos encabezados quedan en la misma línea al bajar.
      style={{ top: "calc(4rem + env(safe-area-inset-top))" }}
      aria-label="Ranking y tablón"
    >
      {/* ---------- Ranking ---------- */}
      <section className="flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border py-3">
          <h2 className="font-display-expanded flex h-8 items-center gap-2 text-sm">
            <span className="size-1.5 rounded-[1px] bg-primary" aria-hidden />
            Ranking de la semana
          </h2>
          <span className="section-label">7 días</span>
        </div>

        {ranking === null ? (
          <div className="flex flex-col gap-2 pt-4">
            <Skeleton className="h-[88px] w-full bg-card" />
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-11 w-full bg-card" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <p className="pt-4 text-sm text-muted-foreground">Esta semana todavía no hay movimiento. Subí algo y arrancá vos.</p>
        ) : (
          <ol className="flex flex-col pt-3">
            {rows.map(({ track, weekLikes }, pos) => {
              const pt = rankQueue[pos];
              const isCurrent = current?.id === track.id;
              const playing = isCurrent && isPlaying;
              const first = pos === 0;
              return (
                <li
                  key={track.id}
                  className={cn(
                    "group relative flex items-center gap-3 rounded-md transition-colors",
                    first ? "mb-2 border border-border bg-card p-3 hover:border-wave" : "px-1 py-2 hover:bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "data shrink-0 text-right tabular-nums",
                      first ? "hidden" : "w-6 text-xs",
                      pos < 3 ? "text-primary" : "text-muted-foreground",
                    )}
                  >
                    {String(pos + 1).padStart(2, "0")}
                  </span>
                  <div className="relative shrink-0">
                    <Cover
                      src={pt.coverUrl}
                      alt=""
                      className={first ? "size-16 rounded-sm" : "size-10 rounded-xs"}
                      iconSize={first ? "size-6" : "size-4"}
                    />
                    <PlayButton
                      size="sm"
                      className={cn(
                        "absolute inset-0 m-auto transition-opacity focus-visible:opacity-100",
                        first ? "size-9" : "size-7 [&_svg]:size-3",
                        playing ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                      )}
                      playing={playing}
                      label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
                      onClick={() => playOrToggle(pt, rankQueue)}
                    />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {first && <span className="section-label text-primary">Número 1</span>}
                    <Link
                      href={`/tema/${track.id}`}
                      className={cn(
                        "flex items-center gap-2 truncate font-semibold after:absolute after:inset-0",
                        first ? "text-[15px]" : "text-sm",
                      )}
                    >
                      {isCurrent && <Equalizer playing={isPlaying} />}
                      <span className="truncate">{track.title}</span>
                    </Link>
                    <span className="truncate text-xs text-muted-foreground">@{pt.username}</span>
                  </div>
                  <span className="data flex shrink-0 flex-col items-end gap-1 text-[11px] text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <Headphones className="size-3" strokeWidth={1.5} /> {formatNumber(track.plays)}
                    </span>
                    {weekLikes > 0 && (
                      <span className="flex items-center gap-1">
                        <Heart className="size-3" strokeWidth={1.5} /> {formatNumber(weekLikes)}
                      </span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        <p className="section-label pt-3 text-[10px] tracking-[0.14em]">Puntaje: likes de la semana ×3 + plays</p>
      </section>

      {/* ---------- Tablón ---------- */}
      <section className="flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border pb-3">
          <h2 className="font-display-expanded flex items-center gap-2 text-sm">
            <span className="size-1.5 rounded-[1px] bg-chip" aria-hidden />
            En el tablón
          </h2>
          <Link href="/tablon" className="section-label hover:text-chip">
            Ver todo
          </Link>
        </div>
        {posts === null ? (
          <Skeleton className="mt-3 h-24 w-full bg-card" />
        ) : posts.length === 0 ? (
          <p className="pt-3 text-sm text-muted-foreground">No hay pedidos abiertos ahora.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border border-b border-border">
            {posts.slice(0, 4).map((p) => (
              <li key={p.id} className="group relative flex flex-col gap-1.5 py-3">
                <div className="flex items-center justify-between gap-3">
                  <span className="section-label flex items-center gap-1.5 text-primary">
                    {(() => {
                      const Icon = kindIcon[p.kind];
                      return <Icon className="size-3.5" />;
                    })()}
                    {kindLabel[p.kind]}
                  </span>
                  <span className="data text-[11px] text-muted-foreground">{timeAgo(p.created_at)}</span>
                </div>
                <Link href={`/tablon/${p.id}`} className="line-clamp-2 text-sm text-chip after:absolute after:inset-0 group-hover:text-foreground">
                  {p.body}
                </Link>
                {p.author && <span className="text-xs text-muted-foreground">@{p.author.username}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
    </aside>
  );
}

export default function HomePage() {
  const [genre, setGenre] = useState<string | null>(null);
  const counts = useAsync(getCounts, []);
  const used = useAsync(getUsedStylesAndMoods, []);
  const ranking = useAsync(() => getWeeklyRanking(8), []);
  const posts = useAsync(() => getOpenPosts(10), []);
  const genres = useMemo(() => mergeOptions(GENRES, used.data?.styles ?? []), [used.data]);

  return (
    <>
      <TopBar />
      <main className="mx-auto flex w-full max-w-3xl flex-col px-gutter pt-8 md:pt-14 lg:max-w-6xl lg:px-8 lg:pt-10">
        {/* ---------- Portada ---------- */}
        <section className="flex flex-col gap-7">
          {counts.data ? (
            <Eyebrow className="self-start">
              <span className="whitespace-nowrap">
                {formatNumber(counts.data.tracks)} {counts.data.tracks === 1 ? "tema" : "temas"}
              </span>
              <span className="text-wave">·</span>
              <span className="whitespace-nowrap">
                {formatNumber(counts.data.profiles)} {counts.data.profiles === 1 ? "artista" : "artistas"}
              </span>
            </Eyebrow>
          ) : (
            <Skeleton className="h-[30px] w-44 bg-card" />
          )}

          <h1 className="font-display-expanded text-hero font-black">
            Subí el beat.
            <br />
            Encontrá la <span className="text-primary">voz.</span>
          </h1>

          <p className="max-w-xl text-lead text-muted-foreground">
            Hecha desde el under, para el under. Subir, escuchar y conectar es{" "}
            <strong className="font-semibold text-foreground">gratis</strong>.
          </p>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Button size="lg" className="w-full sm:w-auto" asChild>
              <Link href="/subir">
                <Plus strokeWidth={2} /> Subí tu beat
              </Link>
            </Button>
            <Button size="lg" variant="outline" className="w-full sm:w-auto" asChild>
              <a href="#feed">
                <Headphones strokeWidth={1.5} /> Escuchar lo último
              </a>
            </Button>
          </div>
        </section>

        <PianoRoll className="mt-12 mb-10 md:mt-16" />

        {/* En compu: feed a la izquierda y columna fija a la derecha (ranking y tablón) */}
        <div className="lg:@wide:grid lg:@wide:grid-cols-[minmax(0,1fr)_320px] lg:@wide:items-start lg:@wide:gap-12 xl:@wide:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            {/* ---------- Géneros (quedan fijos arriba al bajar) ---------- */}
            <div
              id="feed"
              className="sticky z-20 -mx-gutter scroll-mt-16 border-b border-border bg-background/90 px-gutter py-3 backdrop-blur-md"
              style={{ top: "calc(4rem + env(safe-area-inset-top))" }}
            >
              <div className="-mx-gutter flex gap-2 overflow-x-auto px-gutter scrollbar-none" role="group" aria-label="Filtrar por género">
                <ChipButton active={genre === null} onClick={() => setGenre(null)}>
                  Todo
                </ChipButton>
                {genres.map((g) => (
                  <ChipButton key={g} active={genre === g} onClick={() => setGenre(genre === g ? null : g)}>
                    {g}
                  </ChipButton>
                ))}
              </div>
            </div>


            {/* ---------- Feed (se arma de nuevo al cambiar de género) ---------- */}
            <HomeFeed key={genre ?? ""} genre={genre} ranking={ranking.data} posts={posts.data} />
          </div>

          <SideColumn ranking={ranking.data} posts={posts.data} />
        </div>
      </main>
    </>
  );
}
