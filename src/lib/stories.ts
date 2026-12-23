import { TRACK_COLUMNS } from "@/lib/queries";
import { removeOwnFile } from "@/lib/storage";
import { publicUrl, supabase } from "@/lib/supabase";
import type { ProfileLite, Track } from "@/lib/types";

/*
  Historias musicales de 24 horas y destacadas (migración 20261223_historias.sql).
  Quién ve qué lo decide la base: a las 24 horas una historia queda solo para su dueño, salvo que esté en una destacada.
*/

export const STORY_MAX_SECONDS = 30;
export const STORY_MIN_SECONDS = 3;
export const STORY_BARS = 48;

export type Story = {
  id: string;
  user_id: string;
  track_id: string | null;
  audio_path: string | null;
  cover_path: string | null;
  title: string | null;
  caption: string | null;
  start_s: number;
  duration_s: number;
  peaks: number[] | null;
  created_at: string;
  expires_at: string;
  author: ProfileLite | null;
  track: Track | null;
};

/** Las historias de una persona (o de una destacada), de la más vieja a la más nueva. */
export type StoryGroup = {
  key: string;
  userId: string;
  author: ProfileLite;
  stories: Story[];
  /** Nombre de la destacada, si es una. */
  highlight?: string;
};

export type Highlight = { id: string; name: string; stories: Story[] };

const STORY_COLUMNS =
  "id,user_id,track_id,audio_path,cover_path,title,caption,start_s,duration_s,peaks,created_at,expires_at," +
  `author:profiles!stories_user_id_fkey(username,display_name,avatar_url),track:tracks!stories_track_id_fkey(${TRACK_COLUMNS})`;

/** La base todavía no tiene las tablas de historias: la web sigue igual que siempre, sin mostrar nada de esto. */
function notReady(error: { message: string; code?: string } | null) {
  return !!error && /PGRST20[05]|42P01|does not exist|schema cache/i.test(`${error.message} ${error.code ?? ""}`);
}

function check(error: { message: string } | null) {
  if (error) throw error;
}

/** PostgREST devuelve los numeric como número o como texto según la versión. */
function clean(rows: unknown) {
  return ((rows ?? []) as Story[])
    .map((s) => ({ ...s, start_s: Number(s.start_s), duration_s: Number(s.duration_s) }))
    // El tema pasó a privado o se borró: no hay nada para escuchar.
    .filter((s) => s.audio_path || s.track);
}

export function isLive(s: Story) {
  return new Date(s.expires_at).getTime() > Date.now();
}

export function storyTitle(s: Story) {
  return s.track?.title ?? s.title ?? "Fragmento";
}

export function storyAudioUrl(s: Story) {
  return publicUrl("audio", s.audio_path ?? s.track?.audio_path) ?? "";
}

export function storyCoverUrl(s: Story) {
  return publicUrl("covers", s.cover_path ?? s.track?.cover_path);
}

/* ---------- Lecturas ---------- */

/** Historias vigentes de todos, agrupadas por persona. Null si la base todavía no las tiene activadas. */
export async function getActiveStories(): Promise<StoryGroup[] | null> {
  const { data, error } = await supabase
    .from("stories")
    .select(STORY_COLUMNS)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(200);
  if (notReady(error)) return null;
  check(error);
  const groups = new Map<string, StoryGroup>();
  for (const s of clean(data)) {
    if (!s.author) continue;
    const g = groups.get(s.user_id) ?? { key: s.user_id, userId: s.user_id, author: s.author, stories: [] };
    g.stories.unshift(s);
    groups.set(s.user_id, g);
  }
  return [...groups.values()];
}

/** Las historias que puedo ver de alguien: vigentes o en destacadas; si soy yo, también mi archivo. */
export async function getStoriesByUser(userId: string): Promise<Story[] | null> {
  const { data, error } = await supabase
    .from("stories")
    .select(STORY_COLUMNS)
    .eq("user_id", userId)
    .order("created_at", { ascending: true })
    .limit(500);
  if (notReady(error)) return null;
  check(error);
  return clean(data);
}

export async function getHighlights(userId: string, stories: Story[]): Promise<Highlight[]> {
  const { data, error } = await supabase
    .from("story_highlights")
    .select("id,name,created_at,items:story_highlight_items!story_highlight_items_highlight_fkey(story_id)")
    .eq("user_id", userId)
    .order("created_at", { ascending: false });
  if (notReady(error)) return [];
  check(error);
  const rows = (data ?? []) as unknown as { id: string; name: string; items: { story_id: string }[] }[];
  return rows.map((h) => {
    const ids = new Set(h.items.map((i) => i.story_id));
    return { id: h.id, name: h.name, stories: stories.filter((s) => ids.has(s.id)) };
  });
}

/** A quiénes sigo: sus historias van primero. */
export async function getFollowedIds(uid: string) {
  const { data } = await supabase.from("follows").select("followee_id").eq("follower_id", uid).limit(1000);
  return new Set((data ?? []).map((f) => f.followee_id as string));
}

/* ---------- Vistas ---------- */

const SEEN_KEY = "mute:historias-vistas";

function readSeen(): string[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return Array.isArray(list) ? (list as string[]) : [];
  } catch {
    return [];
  }
}

/** Cuáles de estas historias ya vi: en este dispositivo y, con cuenta, en cualquiera. */
export async function getSeen(uid: string | undefined, storyIds: string[]) {
  const seen = new Set(readSeen());
  if (uid && storyIds.length) {
    const { data } = await supabase.from("story_views").select("story_id").eq("viewer_id", uid).in("story_id", storyIds);
    for (const v of data ?? []) seen.add(v.story_id as string);
  }
  return seen;
}

export function markSeen(story: Story, uid: string | undefined) {
  const list = readSeen();
  if (!list.includes(story.id)) {
    try {
      localStorage.setItem(SEEN_KEY, JSON.stringify([...list, story.id].slice(-500)));
    } catch {
      /* sin espacio o en modo privado: solo no queda marcada */
    }
  }
  // Las propias no cuentan. Si falla no pasa nada: es un contador.
  if (uid && uid !== story.user_id && isLive(story)) {
    void supabase
      .from("story_views")
      .upsert({ story_id: story.id, viewer_id: uid }, { onConflict: "story_id,viewer_id", ignoreDuplicates: true })
      .then(() => undefined);
  }
}

/** Quiénes vieron una historia mía, los últimos primero. */
export async function getViewers(storyId: string) {
  const { data, error } = await supabase
    .from("story_views")
    .select("created_at,viewer:profiles!story_views_viewer_id_fkey(username,display_name,avatar_url)")
    .eq("story_id", storyId)
    .order("created_at", { ascending: false })
    .limit(200);
  check(error);
  return ((data ?? []) as unknown as { created_at: string; viewer: ProfileLite | null }[]).filter((v) => v.viewer) as {
    created_at: string;
    viewer: ProfileLite;
  }[];
}

/* ---------- Escrituras ---------- */

export type NewStory = {
  user_id: string;
  track_id: string | null;
  audio_path: string | null;
  cover_path: string | null;
  title: string | null;
  caption: string | null;
  start_s: number;
  duration_s: number;
  peaks: number[];
};

export async function createStory(row: NewStory) {
  const { error } = await supabase.from("stories").insert(row);
  check(error);
}

/** Borra una historia y sus archivos propios (los del tema original no se tocan). */
export async function deleteStory(s: Story, uid: string, asAdmin = false) {
  const { error } = await supabase.from("stories").delete().eq("id", s.id);
  check(error);
  await removeOwnFile("audio", s.audio_path, uid, asAdmin);
  await removeOwnFile("covers", s.cover_path, uid, asAdmin);
}

/** Crea o actualiza una destacada y deja adentro exactamente `storyIds`. */
export async function saveHighlight(uid: string, h: { id?: string; name: string; storyIds: string[]; before: string[] }) {
  let id = h.id;
  if (id) check((await supabase.from("story_highlights").update({ name: h.name }).eq("id", id)).error);
  else {
    const { data, error } = await supabase.from("story_highlights").insert({ user_id: uid, name: h.name }).select("id").single();
    check(error);
    id = (data as { id: string }).id;
  }
  const add = h.storyIds.filter((s) => !h.before.includes(s));
  const drop = h.before.filter((s) => !h.storyIds.includes(s));
  if (add.length) {
    const rows = add.map((story_id) => ({ user_id: uid, highlight_id: id, story_id }));
    const { error } = await supabase.from("story_highlight_items").insert(rows);
    if (error) {
      // Una destacada nueva sin historias no sirve: se deshace.
      if (!h.id) await supabase.from("story_highlights").delete().eq("id", id);
      throw error;
    }
  }
  if (drop.length) check((await supabase.from("story_highlight_items").delete().eq("highlight_id", id).in("story_id", drop)).error);
}

export async function deleteHighlight(id: string) {
  check((await supabase.from("story_highlights").delete().eq("id", id)).error);
}
