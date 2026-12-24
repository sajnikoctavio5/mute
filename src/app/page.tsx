"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, Headphones, Heart, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { SynthPanel } from "@/components/decor/synth-panel";
import { InstallAppBanner } from "@/components/layout/install-app";
import { TopBar } from "@/components/layout/top-bar";
import { StoriesBar } from "@/components/stories/stories-bar";
import { LogoStamp } from "@/components/mute/logo";
import { ChipButton } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { FeedPost } from "@/components/tracks/feed-post";
import { PostCard } from "@/components/tracks/post-card";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getMyLikes, setLike } from "@/lib/actions";
import { emitLike, useLikeEvents } from "@/lib/like-events";
import { formatNumber, friendlyError, GENRES, mergeOptions } from "@/lib/format";
import { getLatestPosts, getLatestTracks, getUsedStylesAndMoods, getWeeklyRanking } from "@/lib/queries";
import type { Post, Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const PAGE = 8;

type FeedItem =
  | { type: "track"; item: Track }
  | { type: "post"; item: Post }
  | { type: "synth" }
  | { type: "ranking" };

const trackKey = (t: Track) => t.feed_at ?? t.created_at;
const postKey = (p: Post) => p.created_at;

/** Una de las dos listas del feed (temas o posteos), ordenada de lo más nuevo a lo más viejo. */
type Stream<T> = { items: T[]; hasMore: boolean };

/** Suma la página siguiente, sin repetir. */
function append<T extends { id: string }>(prev: Stream<T>, page: T[]): Stream<T> {
  const known = new Set(prev.items.map((x) => x.id));
  return { items: [...prev.items, ...page.filter((x) => !known.has(x.id))], hasMore: page.length === PAGE };
}

/** Al volver a Inicio: entra lo nuevo, sale lo borrado y se conserva lo que ya habías bajado. */
function refresh<T extends { id: string }>(prev: Stream<T>, page: T[], key: (x: T) => string): Stream<T> {
  const last = page.at(-1);
  if (!last || page.length < PAGE) return { items: page, hasMore: false };
  const fresh = new Set(page.map((x) => x.id));
  const older = prev.items.filter((x) => !fresh.has(x.id) && key(x) < key(last));
  return { items: [...page, ...older], hasMore: older.length ? prev.hasMore : true };
}

/**
 * Feed único: temas y posteos mezclados por fecha. Cada lista se pide de a PAGE; al llegar al final
 * se pide más de la que se quedó corta, así nunca aparece algo arriba de lo que ya leíste.
 * El componente que lo usa se monta de nuevo al cambiar de género (key), así arranca de cero.
 */
function useFeed(style: string | null) {
  const [tracks, setTracks] = useState<Stream<Track>>({ items: [], hasMore: true });
  const [posts, setPosts] = useState<Stream<Post>>({ items: [], hasMore: true });
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const loadFirst = useCallback(() => {
    busy.current = true;
    return Promise.all([getLatestTracks(PAGE, { style }), getLatestPosts(PAGE, { style })])
      .then(([t, p]) => {
        setTracks((prev) => refresh(prev, t, trackKey));
        setPosts((prev) => refresh(prev, p, postKey));
        setLoaded(true);
      })
      .catch((err) => setError(friendlyError(err)))
      .finally(() => {
        setLoading(false);
        busy.current = false;
      });
  }, [style]);

  // Primera página (y también cada vez que volvés a Inicio, para ver lo nuevo).
  useEffect(() => {
    void loadFirst();
  }, [loadFirst]);

  // Hasta qué fecha llega cada lista. Más atrás de la más nueva de las dos todavía puede faltar algo.
  const lastTrack = tracks.items.at(-1);
  const lastPost = posts.items.at(-1);
  const trackEdge = tracks.hasMore && lastTrack ? trackKey(lastTrack) : "";
  const postEdge = posts.hasMore && lastPost ? postKey(lastPost) : "";
  const edge = trackEdge > postEdge ? trackEdge : postEdge;

  const loadMore = useCallback(() => {
    if (busy.current) return;
    setLoading(true);
    setError(null);
    if (!loaded) return void loadFirst();
    busy.current = true;
    const next =
      trackEdge >= postEdge
        ? getLatestTracks(PAGE, { offset: tracks.items.length, style }).then((page) => setTracks((prev) => append(prev, page)))
        : getLatestPosts(PAGE, { offset: posts.items.length, style }).then((page) => setPosts((prev) => append(prev, page)));
    void next
      .catch((err) => setError(friendlyError(err)))
      .finally(() => {
        setLoading(false);
        busy.current = false;
      });
  }, [loaded, loadFirst, trackEdge, postEdge, tracks.items.length, posts.items.length, style]);

  const updateTracks = useCallback((fn: (list: Track[]) => Track[]) => setTracks((prev) => ({ ...prev, items: fn(prev.items) })), []);

  return {
    tracks: tracks.items,
    posts: posts.items,
    updateTracks,
    edge,
    loading,
    loaded,
    error,
    hasMore: tracks.hasMore || posts.hasMore,
    loadMore,
  };
}

type RankRow = Awaited<ReturnType<typeof getWeeklyRanking>>[number];

function HomeFeed({ genre, ranking }: { genre: string | null; ranking: RankRow[] | null }) {
  const { requireAccount, session } = useAccountGate();
  const feed = useFeed(genre);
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
    feed.updateTracks((list) =>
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

  // Temas y posteos por fecha, con el ranking y el sinte intercalados.
  const items = useMemo<FeedItem[]>(() => {
    const list: FeedItem[] = [
      ...feed.tracks.map((t) => ({ key: trackKey(t), entry: { type: "track" as const, item: t } })),
      ...feed.posts.map((p) => ({ key: postKey(p), entry: { type: "post" as const, item: p } })),
    ]
      .filter((x) => x.key >= feed.edge)
      .sort((a, b) => b.key.localeCompare(a.key))
      .map((x) => x.entry);
    if (list.length) list.splice(Math.min(7, list.length), 0, { type: "synth" });
    if (list.length && !genre) list.splice(Math.min(3, list.length), 0, { type: "ranking" });
    return list;
  }, [feed.tracks, feed.posts, feed.edge, genre]);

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
    <section className="mx-auto flex w-full max-w-xl flex-col pb-10 lg:max-w-[600px]">
          {!feed.loaded && feed.loading ? (
            [0, 1, 2].map((i) => <Skeleton key={i} className={cn("-mx-gutter mb-4 aspect-[4/5] w-auto rounded-none bg-card sm:mx-0 sm:rounded-lg lg:aspect-auto lg:h-[222px]", i === 2 && "hidden lg:block")} />)
          ) : !feed.loaded && feed.error ? (
            <ErrorState message={feed.error} onRetry={() => void feed.loadMore()} />
          ) : items.length === 0 ? (
            <EmptyState title={genre ? `Todavía no hay nada de ${genre}.` : "Todavía no hay nada publicado."}>
              Podés ser el primero en publicar algo.
            </EmptyState>
          ) : (
            items.map((f) => {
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
                return <PostCard key={`p-${f.item.id}`} post={f.item} />;
              if (f.type === "ranking")
                // Solo en el celu: en compu el ranking está en la columna de la derecha.
                return (
                  <div key="ranking" className="py-5 lg:@wide:hidden">
                    <InstallAppBanner />
                    {!!ranking?.length && (
                      <section>
                        <div className="flex items-baseline justify-between">
                          <h2 className="font-heading text-xl">Ranking de la semana</h2>
                          <span className="text-xs text-muted-foreground">likes ×3 + plays</span>
                        </div>
                        <RankingList rows={ranking.slice(0, 5)} className="pt-2" />
                      </section>
                    )}
                  </div>
                );
              if (f.type === "synth")
                return (
                  <SynthPanel key="synth" className="my-8">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                      <div className="flex flex-col gap-1.5">
                        <span className="section-label">Feedback</span>
                        <p className="text-subtitle font-semibold">Devoluciones que sirven para algo</p>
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
              return null;
            })
          )}

          <div ref={sentinel} />
          {feed.loaded && feed.loading && (
            <div className="flex justify-center py-4 text-muted-foreground">
              <Loader2 className="size-5 animate-spin" strokeWidth={1.5} />
            </div>
          )}
          {feed.loaded && feed.error && (
            <ErrorState message={feed.error} onRetry={() => void feed.loadMore()} />
          )}
          {items.length > 0 && !feed.hasMore && (
            <div className="flex flex-col items-center gap-3 py-10 text-center">
              <LogoStamp className="mb-6" />
              <span className="section-label">Llegaste al final</span>
              <Link
                href="/postear"
                className="inline-flex items-center gap-1.5 text-sm text-chip underline-offset-4 hover:underline"
              >
                ¿Buscás beat o voz? Contalo en un posteo <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
              </Link>
            </div>
          )}
        </section>
  );
}

/** Ranking como un chart: puesto, tapa, tema y plays. El naranja solo para el #1 y lo que suena. */
function RankingList({ rows, className }: { rows: RankRow[]; className?: string }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const queue = useMemo(() => rows.map((r) => toPlayerTrack(r.track)), [rows]);
  return (
    <ol className={cn("flex flex-col", className)}>
      {rows.map(({ track, weekLikes }, pos) => {
        const pt = queue[pos];
        const isCurrent = current?.id === track.id;
        const playing = isCurrent && isPlaying;
        return (
          <li key={track.id} className="group relative -mx-2 flex h-15 items-center gap-3 rounded-md px-2 transition-colors hover:bg-card">
            <span className={cn("data w-5 shrink-0 text-sm", pos === 0 ? "text-foreground" : "text-muted-foreground")}>
              {pos + 1}
            </span>
            <div className="relative shrink-0">
              <Cover id={pt.id} title={pt.title} src={pt.coverUrl} alt="" className="size-11 rounded-xs" />
              <PlayButton
                size="sm"
                className={cn(
                  "absolute inset-0 m-auto size-7 transition-opacity focus-visible:opacity-100 [&_svg]:size-3",
                  playing ? "opacity-100" : "opacity-0 group-hover:opacity-100",
                )}
                playing={playing}
                label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
                onClick={() => playOrToggle(pt, queue)}
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <Link href={`/tema/${track.id}`} className="flex items-center gap-2 truncate text-sm font-semibold after:absolute after:inset-0">
                {isCurrent && <Equalizer playing={isPlaying} />}
                <span className="truncate">{track.title}</span>
              </Link>
              <span className="truncate text-sm text-muted-foreground">@{pt.username}</span>
            </div>
            <span className="data flex shrink-0 flex-col items-end text-xs leading-snug">
              <span className="flex items-center gap-1 text-chip">
                <Headphones className="size-3 text-muted-foreground" strokeWidth={1.5} /> {formatNumber(track.plays)}
              </span>
              {weekLikes > 0 && (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Heart className="size-3" strokeWidth={1.5} /> {formatNumber(weekLikes)}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Columna derecha de Inicio, solo en compu: ranking de la semana. Queda fija al bajar. */
function SideColumn({ ranking }: { ranking: RankRow[] | null }) {
  const rows = (ranking ?? []).slice(0, 6);

  return (
    <aside
      className="sticky hidden flex-col gap-10 lg:@wide:flex"
      // Misma altura que la fila de géneros: los dos encabezados quedan en la misma línea al bajar.
      style={{ top: "calc(4rem + env(safe-area-inset-top))" }}
      aria-label="Ranking de la semana"
    >
      {/* ---------- Ranking ---------- */}
      <section className="flex flex-col">
        <div className="flex items-center justify-between gap-3 border-b border-border py-3">
          <h2 className="font-heading flex h-8 items-center text-base">Ranking de la semana</h2>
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
          <RankingList rows={rows} className="pt-2" />
        )}
        <p className="pt-3 text-xs text-muted-foreground">Puntaje: likes de la semana ×3 + plays</p>
      </section>
    </aside>
  );
}

export default function HomePage() {
  const [genre, setGenre] = useState<string | null>(null);
  const used = useAsync(getUsedStylesAndMoods, []);
  const ranking = useAsync(() => getWeeklyRanking(8), []);
  const genres = useMemo(() => mergeOptions(GENRES, used.data?.styles ?? []), [used.data]);

  return (
    <>
      <TopBar />
      <main className="mx-auto flex w-full max-w-3xl flex-col px-gutter lg:max-w-6xl lg:px-8 lg:pt-2">
        <h1 className="sr-only">Inicio</h1>
        <StoriesBar />

        {/* En compu: feed a la izquierda y columna fija a la derecha (ranking) */}
        <div className="lg:@wide:grid lg:@wide:grid-cols-[minmax(0,1fr)_320px] lg:@wide:items-start lg:@wide:gap-12 xl:@wide:grid-cols-[minmax(0,1fr)_360px]">
          <div className="min-w-0">
            {/* ---------- Géneros (quedan fijos arriba al bajar) ---------- */}
            <div
              id="feed"
              className="sticky z-20 -mx-gutter scroll-mt-16 bg-background/95 px-gutter pt-1 pb-3 backdrop-blur-md lg:border-b lg:border-border lg:py-2.5"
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
            <HomeFeed key={genre ?? ""} genre={genre} ranking={ranking.data} />
          </div>

          <SideColumn ranking={ranking.data} />
        </div>
      </main>
    </>
  );
}
