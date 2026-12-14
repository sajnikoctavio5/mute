import { supabase } from "@/lib/supabase";

/*
  Estadísticas de tus propios temas. Las series por día salen de dos funciones de la base
  (my_stats_daily y my_stats_by_track, ver supabase/migrations/20261214_estadisticas.sql),
  que solo devuelven datos de los temas del usuario logueado y no cuentan lo que hizo él mismo.
*/

export type StatsMetric = "plays" | "likes" | "comments" | "ratings";

export type DailyStat = { day: string; plays: number; likes: number; comments: number; ratings: number };
export type TrackStat = { track_id: string; plays: number; likes: number; comments: number; ratings: number };

export type MyTrackLite = {
  id: string;
  title: string;
  cover_path: string | null;
  plays: number;
  likes_count: number;
  ratings_count: number;
  avg_stars: number | null;
  created_at: string;
};

export type RecentComment = {
  id: string;
  track_id: string;
  body: string;
  created_at: string;
  profile: { username: string } | null;
  track: { title: string } | null;
};

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Fecha "AAAA-MM-DD" en hora de Argentina (la misma que usa la base para agrupar por día). */
export function isoDayAR(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);
}

/** Rango que termina hoy y abarca `days` días. */
export function rangeFor(days: number) {
  const to = new Date();
  const from = new Date(to.getTime() - (days - 1) * 24 * 60 * 60 * 1000);
  return { from: isoDayAR(from), to: isoDayAR(to) };
}

export async function getMyTracksLite(uid: string) {
  const { data, error } = await supabase
    .from("tracks")
    .select("id,title,cover_path,plays,likes_count,ratings_count,avg_stars,created_at")
    .eq("user_id", uid)
    .order("created_at", { ascending: false });
  fail(error);
  return (data ?? []) as MyTrackLite[];
}

export async function getDailyStats(from: string, to: string, trackId: string | null) {
  const { data, error } = await supabase.rpc("my_stats_daily", { p_from: from, p_to: to, p_track: trackId });
  fail(error);
  return (data ?? []) as DailyStat[];
}

export async function getStatsByTrack(from: string, to: string) {
  const { data, error } = await supabase.rpc("my_stats_by_track", { p_from: from, p_to: to });
  fail(error);
  return (data ?? []) as TrackStat[];
}

/** Total de comentarios de otros en tus temas (de siempre), por tema. */
export async function getCommentCounts(uid: string, trackIds: string[]) {
  if (trackIds.length === 0) return new Map<string, number>();
  const { data, error } = await supabase
    .from("comments")
    .select("track_id")
    .in("track_id", trackIds)
    .neq("user_id", uid);
  fail(error);
  const counts = new Map<string, number>();
  for (const c of data ?? []) counts.set(c.track_id, (counts.get(c.track_id) ?? 0) + 1);
  return counts;
}

/** Últimos comentarios que te dejaron (en todos tus temas o en uno). */
export async function getRecentCommentsOnMine(uid: string, trackIds: string[], limit = 6) {
  if (trackIds.length === 0) return [];
  const { data, error } = await supabase
    .from("comments")
    .select(
      "id,track_id,body,created_at,profile:profiles!comments_user_id_fkey(username),track:tracks!comments_track_id_fkey(title)",
    )
    .in("track_id", trackIds)
    .neq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(limit);
  fail(error);
  return (data ?? []) as unknown as RecentComment[];
}
