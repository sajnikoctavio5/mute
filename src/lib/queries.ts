import { supabase } from "@/lib/supabase";
import type { Comment, Notification, Playlist, Post, PostReply, Profile, ProfileLite, Track, TrackKind } from "@/lib/types";

/*
  Ojo con PostgREST: tracks y profiles están unidas por varios caminos,
  así que SIEMPRE se nombra la FK (ver CLAUDE.md, "Trampa conocida").
  Y en profiles nunca se pide city ni select('*').
*/

export const TRACK_COLUMNS =
  "id,user_id,title,bpm,musical_key,style,mood,audio_path,cover_path,plays,avg_stars,ratings_count,likes_count,allow_download,price_ars,price_mp3_ars,price_wav_ars,master_mp3_path,master_wav_path,created_at," +
  "profile:profiles!tracks_user_id_fkey(username,display_name,avatar_url)";

export const PROFILE_COLUMNS =
  "id,username,display_name,role,styles,bio,avatar_url,instagram,whatsapp,spotify,created_at";

const PROFILE_LITE = "username,display_name,avatar_url";

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

let privacyColumn = true;

/**
 * Corre una consulta de temas sacando los privados (también los propios: en el feed y el ranking no van).
 * Si la base todavía no tiene la columna is_private, la corre sin ese filtro.
 */
async function publicOnly<T>(build: (hidePrivate: boolean) => PromiseLike<{ data: T | null; error: { message: string } | null }>) {
  if (privacyColumn) {
    const res = await build(true);
    if (!res.error || !/is_private/.test(res.error.message)) return res;
    privacyColumn = false;
  }
  return build(false);
}

let feedAtColumn = true;

/**
 * Últimos temas. Con offset se pagina (feed infinito); con style se filtra por género.
 * Ordena por feed_at (fecha de subida + el empujón de Respeto, si lo ganó); si la base
 * todavía no tiene esa columna, ordena por fecha de subida.
 */
export async function getLatestTracks(limit = 30, opts: { offset?: number; style?: string | null } = {}) {
  const from = opts.offset ?? 0;
  const run = (orderBy: "feed_at" | "created_at") =>
    publicOnly((hide) => {
      let query = supabase
        .from("tracks")
        .select(TRACK_COLUMNS)
        .order(orderBy, { ascending: false })
        .range(from, from + limit - 1);
      if (opts.style) query = query.ilike("style", opts.style);
      if (hide) query = query.eq("is_private", false);
      return query;
    });
  let res = await run(feedAtColumn ? "feed_at" : "created_at");
  if (res.error && feedAtColumn && /feed_at/.test(res.error.message)) {
    feedAtColumn = false;
    res = await run("created_at");
  }
  fail(res.error);
  return (res.data ?? []) as unknown as Track[];
}

export type Respect = { total: number; towardBoost: number };

/** Respeto de un usuario: feedbacks que sumaron y cuántos lleva hacia el próximo empujón (0–3). Null si la base no lo tiene todavía. */
export async function getRespect(userId: string): Promise<Respect | null> {
  const { data, error } = await supabase.rpc("respect_summary", { p_user: userId });
  if (error) return null;
  const row = (Array.isArray(data) ? data[0] : data) as { total: number; toward_boost: number } | undefined;
  return row ? { total: row.total ?? 0, towardBoost: row.toward_boost ?? 0 } : { total: 0, towardBoost: 0 };
}

export async function getMostPlayed(limit = 10) {
  const { data, error } = await publicOnly((hide) => {
    let query = supabase.from("tracks").select(TRACK_COLUMNS).order("plays", { ascending: false }).limit(limit);
    if (hide) query = query.eq("is_private", false);
    return query;
  });
  fail(error);
  return (data ?? []) as unknown as Track[];
}

/**
 * Ranking de la semana: likes de los últimos 7 días + plays.
 * Puntaje = likes de la semana × 3 + plays totales (la base no guarda plays por fecha).
 */
export async function getWeeklyRanking(limit = 5) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const [{ data: likes, error: likesError }, tracks] = await Promise.all([
    supabase.from("likes").select("track_id").gte("created_at", since),
    getMostPlayed(50),
  ]);
  fail(likesError);
  const weekLikes = new Map<string, number>();
  for (const l of likes ?? []) weekLikes.set(l.track_id, (weekLikes.get(l.track_id) ?? 0) + 1);
  return tracks
    .map((t) => ({ track: t, weekLikes: weekLikes.get(t.id) ?? 0, score: (weekLikes.get(t.id) ?? 0) * 3 + t.plays }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}

export async function getOpenPosts(limit = 10) {
  const { data, error } = await supabase
    .from("posts")
    .select(
      "id,body,kind,style,closed,created_at,author:profiles!posts_user_id_fkey(username),track:tracks!posts_track_id_fkey(id,title)",
    )
    .eq("closed", false)
    .order("created_at", { ascending: false })
    .limit(limit);
  fail(error);
  return (data ?? []) as unknown as Post[];
}

const POST_COLUMNS =
  `id,user_id,body,kind,style,closed,created_at,author:profiles!posts_user_id_fkey(${PROFILE_LITE}),track:tracks!posts_track_id_fkey(id,title),replies:post_replies(count)`;

export async function getPosts(f: { kind?: Post["kind"] | null; onlyOpen?: boolean; limit?: number } = {}) {
  let query = supabase.from("posts").select(POST_COLUMNS).order("created_at", { ascending: false }).limit(f.limit ?? 50);
  if (f.kind) query = query.eq("kind", f.kind);
  if (f.onlyOpen) query = query.eq("closed", false);
  const { data, error } = await query;
  fail(error);
  return (data ?? []) as unknown as Post[];
}

export async function getPost(id: string) {
  const { data, error } = await supabase.from("posts").select(POST_COLUMNS).eq("id", id).maybeSingle();
  fail(error);
  return data as unknown as Post | null;
}

export async function getPostReplies(postId: string) {
  const { data, error } = await supabase
    .from("post_replies")
    .select(
      `id,post_id,user_id,body,created_at,author:profiles!post_replies_user_id_fkey(${PROFILE_LITE}),track:tracks!post_replies_track_id_fkey(id,title)`,
    )
    .eq("post_id", postId)
    .order("created_at", { ascending: true });
  fail(error);
  return (data ?? []) as unknown as PostReply[];
}

/** Temas propios (para adjuntar a un posteo o a una respuesta). */
export async function getMyTrackOptions(uid: string) {
  const { data, error } = await supabase
    .from("tracks")
    .select("id,title")
    .eq("user_id", uid)
    .order("created_at", { ascending: false })
    .limit(50);
  fail(error);
  return (data ?? []) as { id: string; title: string }[];
}

let notifDetail = true;

export async function getNotifications(uid: string, limit = 80) {
  const run = (detail: boolean) =>
    supabase
      .from("notifications")
      .select(
        `id,type,track_id,post_id,stars,read,created_at${detail ? ",detail" : ""},` +
          `actor:profiles!notifications_actor_id_fkey(id,${PROFILE_LITE}),track:tracks!notifications_track_id_fkey(title,cover_path)`,
      )
      .eq("user_id", uid)
      .order("created_at", { ascending: false })
      .limit(limit);
  let res = await run(notifDetail);
  // Si la base todavía no tiene la columna detail (migración del chat), se pide sin ella.
  if (res.error && notifDetail && /detail/.test(res.error.message)) {
    notifDetail = false;
    res = await run(false);
  }
  fail(res.error);
  return (res.data ?? []) as unknown as Notification[];
}

export async function getUnreadCount(uid: string) {
  const { count } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("user_id", uid)
    .eq("read", false);
  return count ?? 0;
}

export async function getCounts() {
  const [tracks, profiles] = await Promise.all([
    supabase.from("tracks").select("id", { count: "exact", head: true }),
    supabase.from("profiles").select("id", { count: "exact", head: true }),
  ]);
  return { tracks: tracks.count ?? 0, profiles: profiles.count ?? 0 };
}

/**
 * Suma `is_private` a los temas (para el candadito y el formulario).
 * Va aparte para que nada se rompa si la base todavía no tiene la columna.
 */
async function withPrivacy(tracks: Track[]) {
  if (!tracks.length) return tracks;
  const ids = tracks.map((t) => t.id);
  const { data, error } = await supabase.from("tracks").select("id,is_private").in("id", ids);
  if (error || !data) return tracks;
  const priv = new Map((data as { id: string; is_private: boolean }[]).map((r) => [r.id, r.is_private]));
  return tracks.map((t) => ({ ...t, is_private: priv.get(t.id) ?? false }));
}

export async function getTrack(id: string) {
  // Con créditos y versiones; si la base todavía no tiene esas columnas, sin ellas.
  let { data, error } = await supabase
    .from("tracks")
    .select(`${TRACK_COLUMNS},credits,version_of,version_label,kind,video_url`)
    .eq("id", id)
    .maybeSingle();
  // Sin la columna del videoclip (si la base todavía no la tiene), igual que antes.
  if (error && /video_url/.test(error.message)) {
    ({ data, error } = await supabase
      .from("tracks")
      .select(`${TRACK_COLUMNS},credits,version_of,version_label,kind`)
      .eq("id", id)
      .maybeSingle());
  }
  if (error && /kind/.test(error.message)) {
    ({ data, error } = await supabase
      .from("tracks")
      .select(`${TRACK_COLUMNS},credits,version_of,version_label`)
      .eq("id", id)
      .maybeSingle());
  }
  if (error && /credits|version_of|version_label/.test(error.message)) {
    ({ data, error } = await supabase.from("tracks").select(TRACK_COLUMNS).eq("id", id).maybeSingle());
  }
  fail(error);
  if (!data) return null;
  const [track] = await withPrivacy([data as unknown as Track]);
  return track;
}

const COMMENT_COLUMNS = `id,body,parent_id,fb_mix,fb_melody,fb_drums,created_at,user_id,author:profiles!comments_user_id_fkey(${PROFILE_LITE})`;

/**
 * Comentarios de un tema, con el segundo marcado en la onda (at_seconds).
 * Si la base todavía no tiene esa columna (migración 20261214_comentarios_en_la_onda.sql sin correr),
 * los trae igual, sin marcas.
 */
export async function getComments(trackId: string): Promise<Comment[]> {
  const query = (cols: string) =>
    supabase.from("comments").select(cols).eq("track_id", trackId).order("created_at", { ascending: true });
  let { data, error } = await query(`${COMMENT_COLUMNS},at_seconds`);
  if (error && /at_seconds/.test(error.message)) {
    ({ data, error } = await query(COMMENT_COLUMNS));
    if (!error) marksAvailable = false;
  } else if (!error) marksAvailable = true;
  fail(error);
  return ((data ?? []) as unknown as Comment[]).map((c) => ({ ...c, at_seconds: c.at_seconds == null ? null : Number(c.at_seconds) }));
}

let marksAvailable = true;
/** false cuando la base todavía no guarda el segundo de los comentarios. */
export function commentMarksAvailable() {
  return marksAvailable;
}

export async function getProfileByUsername(username: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("username", username.toLowerCase())
    .maybeSingle();
  fail(error);
  return data as Profile | null;
}

export async function getProfileStats(userId: string) {
  const [followers, following, tracks] = await Promise.all([
    supabase.from("follows").select("follower_id", { count: "exact", head: true }).eq("followee_id", userId),
    supabase.from("follows").select("followee_id", { count: "exact", head: true }).eq("follower_id", userId),
    supabase.from("tracks").select("id", { count: "exact", head: true }).eq("user_id", userId),
  ]);
  return { followers: followers.count ?? 0, following: following.count ?? 0, tracks: tracks.count ?? 0 };
}

export async function getTracksByUser(userId: string) {
  const { data, error } = await supabase
    .from("tracks")
    .select(TRACK_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  fail(error);
  return withPrivacy((data ?? []) as unknown as Track[]);
}

/** Limpia el texto de búsqueda para usarlo dentro de un filtro .or() de PostgREST. */
function safeTerm(q: string) {
  return q.replace(/[,()%*\\]/g, " ").trim();
}

export type TrackFilters = {
  q?: string;
  style?: string | null;
  mood?: string | null;
  musicalKey?: string | null;
  bpm?: [number, number] | null;
  kind?: TrackKind | null;
};

export async function searchTracks(f: TrackFilters) {
  let query = supabase.from("tracks").select(TRACK_COLUMNS).order("plays", { ascending: false }).limit(50);
  const term = f.q ? safeTerm(f.q) : "";
  if (term) query = query.or(`title.ilike.%${term}%,style.ilike.%${term}%,mood.ilike.%${term}%`);
  if (f.style) query = query.ilike("style", f.style);
  if (f.mood) query = query.ilike("mood", f.mood);
  if (f.musicalKey) query = query.eq("musical_key", f.musicalKey);
  if (f.bpm) query = query.gte("bpm", f.bpm[0]).lte("bpm", f.bpm[1]);
  if (f.kind) query = query.eq("kind", f.kind);
  const { data, error } = await query;
  fail(error);
  return (data ?? []) as unknown as Track[];
}

export async function searchPeople(q: string) {
  const term = safeTerm(q);
  if (!term) return [];
  const { data, error } = await supabase
    .from("profiles")
    .select(`id,${PROFILE_LITE},role`)
    .or(`username.ilike.%${term}%,display_name.ilike.%${term}%`)
    .limit(10);
  fail(error);
  return (data ?? []) as (ProfileLite & { id: string; role: Profile["role"] })[];
}

/** Personas por ciudad: la ciudad es privada, así que se filtra con la función de la base. */
export async function peopleInCity(q: string) {
  const term = q.trim();
  if (!term) return [];
  const { data, error } = await supabase.rpc("users_in_city", { q: term });
  fail(error);
  return (Array.isArray(data) ? data : []) as (ProfileLite & { id?: string; role?: Profile["role"] })[];
}

/** Estilos y moods que ya existen en la base (incluye los creados por usuarios). */
export async function getUsedStylesAndMoods() {
  const { data, error } = await supabase.from("tracks").select("style,mood,musical_key").limit(1000);
  fail(error);
  const styles = new Set<string>();
  const moods = new Set<string>();
  const keys = new Set<string>();
  for (const row of data ?? []) {
    if (row.style) styles.add(row.style);
    if (row.mood) moods.add(row.mood);
    if (row.musical_key) keys.add(row.musical_key);
  }
  return { styles: [...styles], moods: [...moods], keys: [...keys].sort() };
}

/* ---------- Playlists ---------- */

const PLAYLIST_COLUMNS =
  `id,user_id,name,description,cover_path,is_public,created_at,updated_at,owner:profiles!playlists_user_id_fkey(${PROFILE_LITE}),` +
  "items:playlist_tracks(count)";

/** Las playlists de una persona (las privadas solo las ve su dueño: lo decide la base). */
export async function getUserPlaylists(userId: string) {
  const { data, error } = await supabase
    .from("playlists")
    .select(`${PLAYLIST_COLUMNS},preview:playlist_tracks(track:tracks(cover_path))`)
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .order("position", { referencedTable: "preview", ascending: true })
    .limit(4, { referencedTable: "preview" });
  fail(error);
  return (data ?? []) as unknown as Playlist[];
}

/** Una playlist con sus temas en orden. */
export async function getPlaylist(id: string) {
  const { data, error } = await supabase.from("playlists").select(PLAYLIST_COLUMNS).eq("id", id).maybeSingle();
  fail(error);
  if (!data) return null;
  const { data: rows, error: rowsError } = await supabase
    .from("playlist_tracks")
    .select(`position,added_at,track:tracks(${TRACK_COLUMNS})`)
    .eq("playlist_id", id)
    .order("position", { ascending: true })
    .order("added_at", { ascending: true });
  fail(rowsError);
  const tracks = ((rows ?? []) as unknown as { track: Track | null }[]).map((r) => r.track).filter((t): t is Track => !!t);
  return { playlist: data as unknown as Playlist, tracks };
}

/** En cuáles de mis playlists está un tema (para tildarlas en "Agregar a playlist"). */
export async function getPlaylistsWithTrack(userId: string, trackId: string) {
  const { data, error } = await supabase
    .from("playlist_tracks")
    .select("playlist_id,playlists!inner(user_id)")
    .eq("track_id", trackId)
    .eq("playlists.user_id", userId);
  fail(error);
  return new Set((data ?? []).map((r) => r.playlist_id as string));
}

/**
 * Temas parecidos: mismo estilo y/o BPM cercano (±8, o la mitad/el doble: un trap a 140 y uno a 70
 * se sienten igual). Trae candidatos y los ordena por parecido: estilo igual pesa más, después qué tan
 * cerca está el BPM, y suma un poco si coinciden la tonalidad o el mood.
 */
export async function getSimilarTracks(track: Pick<Track, "id" | "style" | "bpm" | "musical_key" | "mood">, limit = 6) {
  const ors: string[] = [];
  const style = track.style ? safeTerm(track.style) : "";
  if (style) ors.push(`style.ilike."${style.replace(/"/g, "")}"`);
  if (track.bpm) {
    for (const b of [track.bpm, track.bpm / 2, track.bpm * 2]) {
      ors.push(`and(bpm.gte.${Math.floor(b - 8)},bpm.lte.${Math.ceil(b + 8)})`);
    }
  }
  if (!ors.length) return [];
  const { data, error } = await supabase
    .from("tracks")
    .select(TRACK_COLUMNS)
    .neq("id", track.id)
    .or(ors.join(","))
    .order("plays", { ascending: false })
    .limit(40);
  fail(error);
  const bpmGap = (b: number | null) => {
    if (!b || !track.bpm) return Infinity;
    return Math.min(Math.abs(b - track.bpm), Math.abs(b - track.bpm / 2), Math.abs(b - track.bpm * 2));
  };
  const score = (t: Track) => {
    let s = 0;
    if (style && t.style?.toLowerCase() === track.style?.toLowerCase()) s += 3;
    const gap = bpmGap(t.bpm);
    if (gap <= 8) s += 2 - gap / 8; // 2 si es el mismo BPM, 1 si está a 8
    if (track.musical_key && t.musical_key === track.musical_key) s += 0.5;
    if (track.mood && t.mood?.toLowerCase() === track.mood.toLowerCase()) s += 0.5;
    return s;
  };
  return ((data ?? []) as unknown as Track[])
    .map((t) => ({ t, s: score(t) }))
    .filter(({ s }) => s >= 1)
    .sort((a, b) => b.s - a.s || b.t.plays - a.t.plays)
    .slice(0, limit)
    .map(({ t }) => t);
}

/** Todas las versiones de un beat (la primera y las que cuelgan de ella), de la más vieja a la más nueva. */
export async function getVersions(rootId: string) {
  const { data, error } = await supabase
    .from("tracks")
    .select(`${TRACK_COLUMNS},version_of,version_label`)
    .or(`id.eq.${rootId},version_of.eq.${rootId}`)
    .order("created_at", { ascending: true });
  if (error && /version_of|version_label/.test(error.message)) return [];
  fail(error);
  return (data ?? []) as unknown as Track[];
}

/** Qué @usuarios de una lista existen en MUTE (para enlazar los créditos solo a perfiles reales). */
export async function existingUsernames(usernames: string[]) {
  const list = [...new Set(usernames.map((u) => u.toLowerCase()))].filter(Boolean).slice(0, 12);
  if (!list.length) return new Set<string>();
  const { data, error } = await supabase.from("profiles").select("username").in("username", list);
  fail(error);
  return new Set((data ?? []).map((p) => (p.username as string).toLowerCase()));
}

/** ¿Otro tema (por ejemplo, otra versión) usa esta misma tapa? Así no se borra al borrar uno. */
export async function coverUsedElsewhere(coverPath: string, exceptId: string) {
  const { count, error } = await supabase
    .from("tracks")
    .select("id", { count: "exact", head: true })
    .eq("cover_path", coverPath)
    .neq("id", exceptId);
  if (error) return true; // ante la duda, no se borra
  return (count ?? 0) > 0;
}

/**
 * Géneros de los temas subidos en los últimos 7 días en toda MUTE (sin privados).
 * Agrupa sin distinguir mayúsculas; los que quedan fuera del top van a "Otros".
 */
export async function getWeeklyGenres(top = 5) {
  const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await publicOnly((hide) => {
    let query = supabase.from("tracks").select("style").gte("created_at", since).limit(1000);
    if (hide) query = query.eq("is_private", false);
    return query;
  });
  fail(error);
  const rows = (data ?? []) as { style: string | null }[];
  const byKey = new Map<string, { name: string; count: number }>();
  for (const { style } of rows) {
    const raw = style?.trim() || "Otro";
    const name = raw.charAt(0).toUpperCase() + raw.slice(1);
    const key = name.toLowerCase();
    const entry = byKey.get(key) ?? { name, count: 0 };
    entry.count++;
    byKey.set(key, entry);
  }
  const sorted = [...byKey.values()].sort((a, b) => b.count - a.count);
  const genres = sorted.slice(0, top);
  const rest = sorted.slice(top).reduce((n, g) => n + g.count, 0);
  if (rest > 0) genres.push({ name: "Otros", count: rest });
  return { total: rows.length, genres };
}

/** Fecha (AAAA-MM-DD) en hora de Argentina, igual que la cuenta la base. */
function dayKeyAR(d: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires" }).format(d);
}

/**
 * Devoluciones que dio una persona en los últimos `days` días, por día (índice 0 = el más viejo, último = hoy).
 * Definición (hilo "Premiar a quien da feedback", 18/12): comentario que no es respuesta, en un tema ajeno,
 * uno por tema. La cuenta la base con rpc('feedback_activity'); si esa migración todavía no está aplicada,
 * se calcula acá con la misma regla.
 */
export async function getFeedbackActivity(userId: string, days = 28) {
  const keys = Array.from({ length: days }, (_, i) => dayKeyAR(new Date(Date.now() - (days - 1 - i) * 86_400_000)));
  const index = new Map(keys.map((k, i) => [k, i]));
  const perDay = Array.from({ length: days }, () => 0);

  const rpc = await supabase.rpc("feedback_activity", { p_user: userId, p_days: days });
  if (!rpc.error) {
    for (const r of (rpc.data ?? []) as { day: string; count: number }[]) {
      const i = index.get(String(r.day).slice(0, 10));
      if (i != null) perDay[i] += Number(r.count) || 0;
    }
    return { perDay, total: perDay.reduce((a, b) => a + b, 0) };
  }

  // Sin la migración: primer comentario (no respuesta) de la persona en cada tema ajeno.
  const { data, error } = await supabase
    .from("comments")
    .select("track_id,created_at,track:tracks!comments_track_id_fkey(user_id)")
    .eq("user_id", userId)
    .is("parent_id", null)
    .order("created_at", { ascending: true })
    .limit(2000);
  fail(error);
  const seen = new Set<string>();
  for (const c of (data ?? []) as unknown as { track_id: string; created_at: string; track: { user_id: string } | null }[]) {
    if (!c.track || c.track.user_id === userId || seen.has(c.track_id)) continue;
    seen.add(c.track_id);
    const i = index.get(dayKeyAR(new Date(c.created_at)));
    if (i != null) perDay[i]++;
  }
  return { perDay, total: perDay.reduce((a, b) => a + b, 0) };
}
