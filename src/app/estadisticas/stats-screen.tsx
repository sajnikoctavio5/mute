"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo } from "react";
import { ArrowUpRight, Headphones, Heart, MessageSquare, Star } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { Cover } from "@/components/tracks/cover";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatStars, timeAgo } from "@/lib/format";
import {
  getCommentCounts,
  getDailyStats,
  getMyTracksLite,
  getRecentCommentsOnMine,
  getStatsByTrack,
  rangeFor,
  type StatsMetric,
} from "@/lib/stats";
import { publicUrl } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

import { StatsChart } from "./stats-chart";

const ALL = "todos";
const RANGES = [7, 30, 90] as const;

const METRICS: { key: StatsMetric; label: string; icon: typeof Headphones }[] = [
  { key: "plays", label: "Escuchas", icon: Headphones },
  { key: "likes", label: "Likes", icon: Heart },
  { key: "comments", label: "Comentarios", icon: MessageSquare },
  { key: "ratings", label: "Calificaciones", icon: Star },
];

export function StatsScreen() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { ready, session } = useAccountGate();
  const uid = session?.user.id;

  const trackId = params.get("tema");
  const days = RANGES.find((r) => String(r) === params.get("dias")) ?? 30;
  const metric = METRICS.find((m) => m.key === params.get("ver"))?.key ?? "plays";

  useEffect(() => {
    if (ready && !session) router.replace("/entrar");
  }, [ready, session, router]);

  /** Cambia un filtro sin sumar entradas al historial. */
  const setParam = (key: string, value: string | null) => {
    const next = new URLSearchParams(params.toString());
    if (value === null) next.delete(key);
    else next.set(key, value);
    const qs = next.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const { from, to } = useMemo(() => rangeFor(days), [days]);

  const tracks = useAsync(async () => {
    if (!uid) return null;
    const list = await getMyTracksLite(uid);
    const comments = await getCommentCounts(uid, list.map((t) => t.id));
    return { list, comments };
  }, [uid]);

  const daily = useAsync(() => (uid ? getDailyStats(from, to, trackId) : Promise.resolve([])), [uid, from, to, trackId]);
  const byTrack = useAsync(() => (uid ? getStatsByTrack(from, to) : Promise.resolve([])), [uid, from, to]);

  const list = tracks.data?.list ?? [];
  const selected = trackId ? list.find((t) => t.id === trackId) ?? null : null;
  const scopeIds = selected ? [selected.id] : list.map((t) => t.id);

  const recent = useAsync(
    () => (uid && scopeIds.length ? getRecentCommentsOnMine(uid, scopeIds) : Promise.resolve([])),
    [uid, scopeIds.join(",")],
  );

  // Totales del período (suma de la serie) y totales históricos (de las columnas de cada tema).
  const periodTotals = useMemo(() => {
    const t = { plays: 0, likes: 0, comments: 0, ratings: 0 };
    for (const d of daily.data ?? []) {
      t.plays += d.plays;
      t.likes += d.likes;
      t.comments += d.comments;
      t.ratings += d.ratings;
    }
    return t;
  }, [daily.data]);

  const allTime = useMemo(() => {
    const scope = selected ? [selected] : list;
    const comments = tracks.data?.comments;
    return {
      plays: scope.reduce((a, t) => a + t.plays, 0),
      likes: scope.reduce((a, t) => a + t.likes_count, 0),
      comments: scope.reduce((a, t) => a + (comments?.get(t.id) ?? 0), 0),
      ratings: scope.reduce((a, t) => a + t.ratings_count, 0),
    };
  }, [selected, list, tracks.data]);

  const ranking = useMemo(() => {
    const per = new Map((byTrack.data ?? []).map((r) => [r.track_id, r]));
    return list
      .map((t) => ({ track: t, period: per.get(t.id) }))
      .sort(
        (a, b) =>
          (b.period?.[metric] ?? 0) - (a.period?.[metric] ?? 0) ||
          (b.period?.plays ?? 0) - (a.period?.plays ?? 0) ||
          b.track.plays - a.track.plays,
      );
  }, [list, byTrack.data, metric]);

  const metricLabel = METRICS.find((m) => m.key === metric)!.label;
  const loadingAll = !ready || tracks.loading;

  return (
    <>
      <TopBar back title="Estadísticas" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-6 pb-10">
        <header>
          <h1 className="font-display-expanded text-title">
            Cómo suenan <span className="text-primary">tus temas</span>
          </h1>
        </header>

        {tracks.error ? (
          <ErrorState message={tracks.error} onRetry={tracks.reload} />
        ) : loadingAll ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-11 bg-card" />
            <div className="grid grid-cols-2 gap-2">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-24 bg-card" />
              ))}
            </div>
            <Skeleton className="h-56 bg-card" />
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            title="Todavía no subiste temas"
            action={
              <Button asChild size="sm">
                <Link href="/subir">Subí tu beat</Link>
              </Button>
            }
          >
            Cuando subas tu primer beat, acá vas a ver quién lo escucha, los likes y los comentarios.
          </EmptyState>
        ) : (
          <>
            {/* Filtros: tema y período, en una sola fila */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex min-w-0 flex-1 flex-col gap-2.5">
                <span className="section-label">Tema</span>
                <Select value={selected?.id ?? ALL} onValueChange={(v) => setParam("tema", v === ALL ? null : v)}>
                  <SelectTrigger
                    className="h-11 w-full rounded-md bg-card data-[size=default]:h-11 dark:bg-card"
                    aria-label="Elegí un tema"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>Todos tus temas ({list.length})</SelectItem>
                    {list.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2.5">
                <span className="section-label">Período</span>
                <div className="flex h-11 rounded-md border border-border bg-card p-1" role="group" aria-label="Período">
                  {RANGES.map((r) => (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={days === r}
                      onClick={() => setParam("dias", r === 30 ? null : String(r))}
                      className={cn(
                        "data flex-1 rounded-sm px-4 text-sm transition-colors sm:flex-none",
                        days === r ? "bg-chip text-background" : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {r}D
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selected && (
              <div className="flex items-center gap-3 rounded-lg border border-border bg-card p-3">
                <Cover src={publicUrl("covers", selected.cover_path)} alt="" className="size-12" iconSize="size-5" />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{selected.title}</p>
                  <p className="data text-xs text-muted-foreground">
                    Subido {timeAgo(selected.created_at)} · ★ {formatStars(selected.avg_stars)} ({selected.ratings_count})
                  </p>
                </div>
                <Link
                  href={`/tema/${selected.id}`}
                  className="flex size-10 shrink-0 items-center justify-center rounded-md border border-border text-chip hover:border-wave"
                  aria-label="Abrir el tema"
                >
                  <ArrowUpRight className="size-4" strokeWidth={1.5} />
                </Link>
              </div>
            )}

            {/* Tarjetas de números: tocar una cambia el gráfico */}
            <section className="grid grid-cols-2 gap-2 lg:grid-cols-4" aria-label="Resumen del período">
              {METRICS.map(({ key, label, icon: Icon }) => {
                const on = metric === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setParam("ver", key === "plays" ? null : key)}
                    className={cn(
                      "relative flex flex-col items-start gap-2 overflow-hidden rounded-lg border bg-card p-3.5 text-left transition-colors",
                      on ? "border-wave" : "border-border hover:border-wave",
                    )}
                  >
                    {on && <span className="absolute inset-x-0 top-0 h-0.5 bg-primary" aria-hidden />}
                    <span className="section-label flex items-center gap-1.5">
                      <Icon className="size-3.5" strokeWidth={1.5} aria-hidden /> {label}
                    </span>
                    <span className="data text-2xl leading-none text-foreground">
                      {daily.loading ? "–" : formatNumber(periodTotals[key])}
                    </span>
                    <span className="data text-[11px] text-muted-foreground">
                      {formatNumber(allTime[key])} en total
                    </span>
                  </button>
                );
              })}
            </section>

            <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="section-label text-chip">{metricLabel} por día</h2>
                <span className="data text-[11px] text-muted-foreground">Últimos {days} días</span>
              </div>
              {daily.error ? (
                <ErrorState message={daily.error} onRetry={daily.reload} />
              ) : daily.loading ? (
                <Skeleton className="h-52 bg-elevated" />
              ) : (
                <StatsChart data={daily.data ?? []} metric={metric} label={metricLabel} />
              )}
              {metric === "plays" && (
                <p className="text-xs text-muted-foreground">
                  Las escuchas por día se cuentan desde que se activaron las estadísticas; el total incluye las de
                  antes. No contamos tus propias escuchas, likes ni comentarios.
                </p>
              )}
            </section>

            {!selected && (
              <section className="flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="section-label text-chip">Tus temas</h2>
                  <span className="data text-[11px] text-muted-foreground">
                    {metricLabel.toLowerCase()} · {days}D
                  </span>
                </div>
                {byTrack.error ? (
                  <ErrorState message={byTrack.error} onRetry={byTrack.reload} />
                ) : (
                  <ol className="flex flex-col divide-y divide-border rounded-lg border border-border bg-card">
                    {ranking.map(({ track, period }, i) => (
                      <li key={track.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setParam("tema", track.id);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className="flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-elevated"
                        >
                          <span className="data w-5 shrink-0 text-right text-xs text-muted-foreground">{i + 1}</span>
                          <Cover
                            src={publicUrl("covers", track.cover_path)}
                            alt=""
                            className="size-10 rounded-sm"
                            iconSize="size-4"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-semibold">{track.title}</span>
                            <span className="data flex gap-3 text-[11px] text-muted-foreground">
                              <span className="flex items-center gap-1">
                                <Headphones className="size-3" strokeWidth={1.5} aria-label="Escuchas" />
                                {formatNumber(period?.plays ?? 0)}
                              </span>
                              <span className="flex items-center gap-1">
                                <Heart className="size-3" strokeWidth={1.5} aria-label="Likes" />
                                {formatNumber(period?.likes ?? 0)}
                              </span>
                              <span className="flex items-center gap-1">
                                <MessageSquare className="size-3" strokeWidth={1.5} aria-label="Comentarios" />
                                {formatNumber(period?.comments ?? 0)}
                              </span>
                            </span>
                          </span>
                          <span className="data shrink-0 text-base text-foreground">
                            {byTrack.loading ? "–" : formatNumber(period?.[metric] ?? 0)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
            )}

            <section className="flex flex-col gap-3">
              <h2 className="section-label text-chip">Últimos comentarios</h2>
              {recent.error ? (
                <ErrorState message={recent.error} onRetry={recent.reload} />
              ) : recent.loading ? (
                <Skeleton className="h-20 bg-card" />
              ) : (recent.data ?? []).length === 0 ? (
                <EmptyState title="Nadie comentó todavía">
                  Compartí el link del tema para que te dejen feedback.
                </EmptyState>
              ) : (
                <ul className="flex flex-col gap-2">
                  {(recent.data ?? []).map((c) => (
                    <li key={c.id}>
                      <Link
                        href={`/tema/${c.track_id}`}
                        className="flex flex-col gap-1.5 rounded-lg border border-border bg-card p-3.5 transition-colors hover:border-wave"
                      >
                        <span className="data text-[11px] text-muted-foreground">
                          @{c.profile?.username ?? "anónimo"}
                          {!selected && c.track?.title ? ` en “${c.track.title}”` : ""} · {timeAgo(c.created_at)}
                        </span>
                        <span className="line-clamp-3 text-sm">{c.body}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
