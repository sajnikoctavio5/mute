import { supabase } from "@/lib/supabase";
import type { Credit, TrackKind } from "@/lib/types";

/*
  Escrituras de la app. Todas pasan por RLS: cada uno solo puede tocar lo propio.
  Los contadores (likes_count, avg_stars, ratings_count) y las notificaciones los mantienen triggers.
  Las funciones tiran el error de Supabase tal cual: mostrarlo con friendlyError().
*/

function check<T extends { error: unknown }>(res: T) {
  if (res.error) throw res.error;
  return res;
}

/* ---------- Likes ---------- */

export async function getMyLike(trackId: string, uid: string) {
  const { data } = await supabase.from("likes").select("track_id").eq("track_id", trackId).eq("user_id", uid).maybeSingle();
  return !!data;
}

/** Cuáles de estos temas tienen tu like (una sola consulta para todo el feed). */
export async function getMyLikes(trackIds: string[], uid: string) {
  if (!trackIds.length) return new Set<string>();
  const { data } = await supabase.from("likes").select("track_id").eq("user_id", uid).in("track_id", trackIds);
  return new Set((data ?? []).map((l) => l.track_id as string));
}

export async function setLike(trackId: string, uid: string, liked: boolean) {
  if (liked) check(await supabase.from("likes").insert({ track_id: trackId, user_id: uid }));
  else check(await supabase.from("likes").delete().eq("track_id", trackId).eq("user_id", uid));
}

/* ---------- Calificación ---------- */

export async function getMyRating(trackId: string, uid: string) {
  const { data } = await supabase.from("ratings").select("stars").eq("track_id", trackId).eq("user_id", uid).maybeSingle();
  return (data?.stars as number | undefined) ?? null;
}

export async function rateTrack(trackId: string, uid: string, stars: number) {
  check(
    await supabase
      .from("ratings")
      .upsert({ track_id: trackId, user_id: uid, stars }, { onConflict: "track_id,user_id" }),
  );
}

/** Promedio y votos actualizados (los recalcula un trigger). */
export async function getTrackStats(trackId: string) {
  const { data } = await supabase
    .from("tracks")
    .select("avg_stars,ratings_count,likes_count")
    .eq("id", trackId)
    .maybeSingle();
  return data as { avg_stars: number | null; ratings_count: number; likes_count: number } | null;
}

/* ---------- Comentarios ---------- */

export async function addComment(c: {
  track_id: string;
  user_id: string;
  body: string;
  parent_id?: string | null;
  fb_mix?: number | null;
  fb_melody?: number | null;
  fb_drums?: number | null;
  /** Segundo marcado en la onda. Solo se manda si hay marca (así anda aunque la base no tenga la columna). */
  at_seconds?: number | null;
}) {
  const { at_seconds, ...rest } = c;
  const row: typeof rest & { at_seconds?: number } = at_seconds == null ? rest : { ...rest, at_seconds };
  check(await supabase.from("comments").insert(row));
}

export async function deleteComment(id: string) {
  check(await supabase.from("comments").delete().eq("id", id));
}

/* ---------- Seguir ---------- */

export async function getIsFollowing(followeeId: string, uid: string) {
  const { data } = await supabase
    .from("follows")
    .select("followee_id")
    .eq("follower_id", uid)
    .eq("followee_id", followeeId)
    .maybeSingle();
  return !!data;
}

export async function setFollow(followeeId: string, uid: string, follow: boolean) {
  if (follow) check(await supabase.from("follows").insert({ follower_id: uid, followee_id: followeeId }));
  else check(await supabase.from("follows").delete().eq("follower_id", uid).eq("followee_id", followeeId));
}

/* ---------- Bloquear ---------- */

export async function getIsBlocked(blockedId: string, uid: string) {
  const { data } = await supabase
    .from("blocks")
    .select("blocked_id")
    .eq("blocker_id", uid)
    .eq("blocked_id", blockedId)
    .maybeSingle();
  return !!data;
}

export async function setBlock(blockedId: string, uid: string, block: boolean) {
  if (block) check(await supabase.from("blocks").insert({ blocker_id: uid, blocked_id: blockedId }));
  else check(await supabase.from("blocks").delete().eq("blocker_id", uid).eq("blocked_id", blockedId));
}

/* ---------- Denuncias ---------- */

export type ReportTarget = "track" | "post" | "profile" | "comment" | "story";

export async function sendReport(uid: string, target_type: ReportTarget, target_id: string, reason: string) {
  check(await supabase.from("reports").insert({ reporter_id: uid, target_type, target_id, reason }));
}

/* ---------- Contacto ---------- */

export async function getContact(userId: string) {
  const { data, error } = await supabase
    .from("profiles")
    .select("username,display_name,instagram,whatsapp,spotify")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw error;
  return data as {
    username: string;
    display_name: string | null;
    instagram: string | null;
    whatsapp: string | null;
    spotify: string | null;
  } | null;
}

/* ---------- Temas ---------- */

export type TrackEditable = {
  title: string;
  bpm: number | null;
  musical_key: string | null;
  style: string | null;
  mood: string | null;
  cover_path?: string | null;
  allow_download: boolean;
  price_mp3_ars: number | null;
  price_wav_ars: number | null;
  master_mp3_path?: string | null;
  master_wav_path?: string | null;
  is_private?: boolean;
  kind?: TrackKind;
  video_url?: string | null;
  credits?: Credit[];
  version_of?: string | null;
  version_label?: string | null;
};

export async function createTrack(
  row: TrackEditable & { user_id: string; audio_path: string; loudness_lufs?: number | null },
) {
  let res = await supabase.from("tracks").insert(row).select("id").single();
  // Si la base todavía no tiene la columna del volumen, se guarda el tema sin la medición.
  if (res.error && "loudness_lufs" in row && /loudness_lufs/.test(res.error.message)) {
    const rest = { ...row };
    delete rest.loudness_lufs;
    res = await supabase.from("tracks").insert(rest).select("id").single();
  }
  const { data } = check(res);
  return (data as { id: string }).id;
}

export async function updateTrack(id: string, row: Partial<TrackEditable>) {
  check(await supabase.from("tracks").update(row).eq("id", id));
}

export async function deleteTrack(id: string) {
  check(await supabase.from("tracks").delete().eq("id", id));
}

/* ---------- Posteos ---------- */

export async function createPost(row: {
  user_id: string;
  body: string;
  kind: "cantante" | "beat" | "colab" | "otro";
  style: string | null;
  track_id: string | null;
  /** Rutas en el bucket covers. Si no hay fotos, no se manda. */
  images?: string[];
}) {
  const { data } = check(await supabase.from("posts").insert(row).select("id").single());
  return (data as { id: string }).id;
}

export async function updatePost(id: string, row: { closed?: boolean; body?: string }) {
  check(await supabase.from("posts").update(row).eq("id", id));
}

export async function deletePost(id: string) {
  check(await supabase.from("posts").delete().eq("id", id));
}

export async function addPostReply(row: { post_id: string; user_id: string; body: string; track_id: string | null }) {
  check(await supabase.from("post_replies").insert(row));
}

export async function deletePostReply(id: string) {
  check(await supabase.from("post_replies").delete().eq("id", id));
}

/* ---------- Notificaciones ---------- */

export async function markNotificationsRead(uid: string) {
  check(await supabase.from("notifications").update({ read: true }).eq("user_id", uid).eq("read", false));
}

/* ---------- Playlists ---------- */

export type PlaylistInput = { name: string; description: string | null; cover_path: string | null; is_public: boolean };

export async function createPlaylist(uid: string, p: PlaylistInput) {
  const { data } = check(await supabase.from("playlists").insert({ ...p, user_id: uid }).select("id").single());
  return (data as { id: string }).id;
}

export async function updatePlaylist(id: string, p: Partial<PlaylistInput>) {
  check(await supabase.from("playlists").update({ ...p, updated_at: new Date().toISOString() }).eq("id", id));
}

export async function deletePlaylist(id: string) {
  check(await supabase.from("playlists").delete().eq("id", id));
}

/** Suma un tema al final de la playlist. */
export async function addToPlaylist(playlistId: string, trackId: string) {
  const { data: last } = await supabase
    .from("playlist_tracks")
    .select("position")
    .eq("playlist_id", playlistId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  check(
    await supabase
      .from("playlist_tracks")
      .insert({ playlist_id: playlistId, track_id: trackId, position: ((last?.position as number | undefined) ?? -1) + 1 }),
  );
}

export async function removeFromPlaylist(playlistId: string, trackId: string) {
  check(await supabase.from("playlist_tracks").delete().eq("playlist_id", playlistId).eq("track_id", trackId));
}

/** Guarda el orden nuevo (posición = lugar en la lista). */
export async function reorderPlaylist(playlistId: string, trackIds: string[]) {
  await Promise.all(
    trackIds.map((trackId, position) =>
      supabase.from("playlist_tracks").update({ position }).eq("playlist_id", playlistId).eq("track_id", trackId).then(check),
    ),
  );
}
