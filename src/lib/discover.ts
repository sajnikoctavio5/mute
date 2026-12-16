import { getLatestTracks, getSimilarTracks, TRACK_COLUMNS } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { ProfileLite, Track } from "@/lib/types";

/*
  Descubrir: filas armadas en el navegador con lo que la base ya deja leer, sin migraciones.
  El "algoritmo" es simple y explicable:
  - Gusto = estilos, moods y BPM de lo que escuchaste en este dispositivo + lo que te gustó (likes)
    + los estilos de tu perfil + a quién seguís.
  - "Para vos" puntúa cada tema por parecido a ese gusto, más un poco de tendencia y de novedad.
  - "Subiendo" = likes y comentarios de los últimos 7 días + plays que pesan más cuanto más nuevo es el tema.
  Lo escuchado se guarda solo en este dispositivo (localStorage), nunca en la base.
*/

/* ---------- Historial local de escucha ---------- */

const HISTORY_KEY = "mute:history:v1";
const HISTORY_MAX = 60;
type HistoryEntry = { id: string; at: number };

export function readHistory(): HistoryEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const list = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
    return Array.isArray(list) ? list.filter((e) => e && typeof e.id === "string") : [];
  } catch {
    return [];
  }
}

/** Anota que se escuchó un tema (lo llama el reproductor). El más reciente queda primero, sin repetir. */
export function rememberListen(id: string) {
  try {
    const list = [{ id, at: Date.now() }, ...readHistory().filter((e) => e.id !== id)].slice(0, HISTORY_MAX);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list));
  } catch {
    /* sin localStorage (modo privado): Descubrir funciona igual, con menos señales */
  }
}

/* ---------- Tipos ---------- */

export type NewProducer = ProfileLite & { id: string; tracks: number; created_at: string };
export type GenreTile = { name: string; count: number; cover: string | null };

export type Discover = {
  /** Hay señales del usuario (escuchas, likes, estilos o seguidos): "Para vos" es personal. */
  personal: boolean;
  /** Por qué se recomienda: los 2 o 3 estilos/moods que más pesan. */
  tasteLabels: string[];
  forYou: Track[];
  rising: Track[];
  fresh: Track[];
  recent: Track[];
  because: { seed: Track; tracks: Track[] } | null;
  producers: NewProducer[];
  genres: GenreTile[];
  explore: Track[];
};

const DAY = 24 * 60 * 60 * 1000;
const norm = (s: string | null | undefined) => (s ?? "").trim().toLowerCase();

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

async function tracksByIds(ids: string[]) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("tracks").select(TRACK_COLUMNS).in("id", ids.slice(0, 60));
  fail(error);
  return (data ?? []) as unknown as Track[];
}

async function weekActivity() {
  const since = new Date(Date.now() - 7 * DAY).toISOString();
  const [likes, comments] = await Promise.all([
    supabase.from("likes").select("track_id").gte("created_at", since).limit(2000),
    supabase.from("comments").select("track_id").gte("created_at", since).limit(2000),
  ]);
  const count = (rows: { track_id: string }[] | null) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.track_id, (m.get(r.track_id) ?? 0) + 1);
    return m;
  };
  // Si alguna lectura falla, la tendencia sale solo de los plays: no se corta la página.
  return { likes: count(likes.data), comments: count(comments.data) };
}

async function myLikesAndFollows(uid: string | null) {
  if (!uid) return { liked: [] as string[], follows: new Set<string>() };
  const [likes, follows] = await Promise.all([
    supabase.from("likes").select("track_id").eq("user_id", uid).order("created_at", { ascending: false }).limit(60),
    supabase.from("follows").select("followee_id").eq("follower_id", uid).limit(500),
  ]);
  return {
    liked: (likes.data ?? []).map((r) => r.track_id as string),
    follows: new Set((follows.data ?? []).map((r) => r.followee_id as string)),
  };
}

async function newProducers(limit = 12): Promise<NewProducer[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("id,username,display_name,avatar_url,role,created_at")
    .in("role", ["productor", "ambos"])
    .order("created_at", { ascending: false })
    .limit(40);
  fail(error);
  const profiles = (data ?? []) as (NewProducer & { role: string })[];
  if (!profiles.length) return [];
  const { data: rows } = await supabase
    .from("tracks")
    .select("user_id")
    .in(
      "user_id",
      profiles.map((p) => p.id),
    )
    .limit(1000);
  const counts = new Map<string, number>();
  for (const r of rows ?? []) counts.set(r.user_id as string, (counts.get(r.user_id as string) ?? 0) + 1);
  return profiles
    .map((p) => ({ id: p.id, username: p.username, display_name: p.display_name, avatar_url: p.avatar_url, created_at: p.created_at, tracks: counts.get(p.id) ?? 0 }))
    .filter((p) => p.tracks > 0)
    .slice(0, limit);
}

/** Un número que cambia una vez por día: el mosaico de Explorar se reordena a diario, no en cada visita. */
function daySeed() {
  return Math.floor(Date.now() / DAY);
}
function seededShuffle<T>(list: T[], seed: number) {
  const out = [...list];
  let s = seed % 2147483647 || 1;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export async function getDiscover(opts: { uid: string | null; myStyles?: string[] | null }): Promise<Discover> {
  const history = readHistory();
  const [pool, week, mine, producers] = await Promise.all([
    getLatestTracks(150),
    weekActivity(),
    myLikesAndFollows(opts.uid),
    newProducers().catch(() => [] as NewProducer[]),
  ]);

  const byId = new Map(pool.map((t) => [t.id, t]));
  const seedIds = [...new Set([...history.map((h) => h.id), ...mine.liked])];
  const missing = seedIds.filter((id) => !byId.has(id));
  for (const t of await tracksByIds(missing).catch(() => [])) byId.set(t.id, t);

  /* ---- Gusto ---- */
  const styleW = new Map<string, number>();
  const moodW = new Map<string, number>();
  const bpms: number[] = [];
  const add = (t: Track | undefined, w: number) => {
    if (!t) return;
    if (t.style) styleW.set(norm(t.style), (styleW.get(norm(t.style)) ?? 0) + w);
    if (t.mood) moodW.set(norm(t.mood), (moodW.get(norm(t.mood)) ?? 0) + w);
    if (t.bpm) bpms.push(t.bpm);
  };
  // Lo escuchado hace poco pesa más que lo de hace semanas.
  history.forEach((h, i) => add(byId.get(h.id), i < 10 ? 1.5 : 1));
  mine.liked.forEach((id) => add(byId.get(id), 2));
  for (const s of opts.myStyles ?? []) styleW.set(norm(s), (styleW.get(norm(s)) ?? 0) + 1.5);

  const maxStyle = Math.max(0, ...styleW.values());
  const maxMood = Math.max(0, ...moodW.values());
  const personal = maxStyle > 0 || maxMood > 0 || mine.follows.size > 0;

  // Nombres con mayúscula tal como los escribió la gente (no en minúscula).
  const pretty = new Map<string, string>();
  for (const t of byId.values()) {
    if (t.style && !pretty.has(norm(t.style))) pretty.set(norm(t.style), t.style);
    if (t.mood && !pretty.has(norm(t.mood))) pretty.set(norm(t.mood), t.mood);
  }
  for (const s of opts.myStyles ?? []) if (!pretty.has(norm(s))) pretty.set(norm(s), s);
  const top = (m: Map<string, number>, n: number) =>
    [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => pretty.get(k) ?? k);
  const tasteLabels = [...top(styleW, 2), ...top(moodW, 1)];

  const sortedBpm = [...bpms].sort((a, b) => a - b);
  const medianBpm = sortedBpm.length ? sortedBpm[Math.floor(sortedBpm.length / 2)] : null;

  /* ---- Tendencia ---- */
  const now = Date.now();
  const ageDays = (t: Track) => Math.max(0, (now - new Date(t.created_at).getTime()) / DAY);
  const trend = (t: Track) =>
    (week.likes.get(t.id) ?? 0) * 3 + (week.comments.get(t.id) ?? 0) * 2 + t.plays / (1 + ageDays(t) / 7);
  const maxTrend = Math.max(1, ...pool.map(trend));

  const rising = pool
    .map((t) => ({ t, s: trend(t) }))
    .filter(({ s }) => s > 0)
    .sort((a, b) => b.s - a.s)
    .slice(0, 12)
    .map(({ t }) => t);

  /* ---- Para vos ---- */
  const heard = new Set(history.map((h) => h.id));
  const liked = new Set(mine.liked);
  const forYou = pool
    .filter((t) => t.user_id !== opts.uid && !liked.has(t.id))
    .map((t) => {
      let s = 0;
      if (maxStyle) s += 3 * ((styleW.get(norm(t.style)) ?? 0) / maxStyle);
      if (maxMood) s += 1.5 * ((moodW.get(norm(t.mood)) ?? 0) / maxMood);
      if (mine.follows.has(t.user_id)) s += 2;
      if (medianBpm && t.bpm) {
        const gap = Math.min(Math.abs(t.bpm - medianBpm), Math.abs(t.bpm - medianBpm / 2), Math.abs(t.bpm - medianBpm * 2));
        if (gap <= 10) s += 0.75 * (1 - gap / 10);
      }
      s += 1.2 * (trend(t) / maxTrend);
      s += ageDays(t) < 14 ? 0.6 * (1 - ageDays(t) / 14) : 0;
      // Lo que ya escuchaste baja, para que la fila traiga cosas nuevas.
      if (heard.has(t.id)) s *= 0.35;
      return { t, s };
    })
    .sort((a, b) => b.s - a.s)
    .slice(0, 14)
    .map(({ t }) => t);

  /* ---- Volvé a escuchar y "Porque escuchaste" ---- */
  const recent = history
    .map((h) => byId.get(h.id))
    .filter((t): t is Track => !!t)
    .slice(0, 12);
  const seed = recent[0] ?? mine.liked.map((id) => byId.get(id)).find((t): t is Track => !!t) ?? null;
  let because: Discover["because"] = null;
  if (seed) {
    const similar = await getSimilarTracks(seed, 12).catch(() => [] as Track[]);
    const shown = new Set(forYou.slice(0, 6).map((t) => t.id));
    const tracks = similar.filter((t) => !shown.has(t.id));
    if (tracks.length >= 3) because = { seed, tracks };
  }

  /* ---- Géneros (con la portada del tema más escuchado de cada uno) ---- */
  const genreMap = new Map<string, GenreTile & { best: number }>();
  for (const t of pool) {
    if (!t.style) continue;
    const k = norm(t.style);
    const g = genreMap.get(k) ?? { name: pretty.get(k) ?? t.style, count: 0, cover: null, best: -1 };
    g.count++;
    if (t.cover_path && t.plays > g.best) {
      g.cover = t.cover_path;
      g.best = t.plays;
    }
    genreMap.set(k, g);
  }
  const genres = [...genreMap.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 12)
    .map(({ name, count, cover }) => ({ name, count, cover }));

  /* ---- Mosaico tipo lupa: lo que no apareció arriba, mezclado del día ---- */
  const used = new Set([...forYou.slice(0, 8), ...rising.slice(0, 8)].map((t) => t.id));
  const explore = seededShuffle(
    pool.filter((t) => !used.has(t.id)),
    daySeed(),
  ).slice(0, 30);

  return {
    personal,
    tasteLabels,
    forYou,
    rising,
    fresh: pool.slice(0, 12),
    recent,
    because,
    producers,
    genres,
    explore,
  };
}

/** Vista de un género: lo más escuchado y lo último. */
export async function getGenre(style: string) {
  const [top, fresh] = await Promise.all([
    (async () => {
      const { data, error } = await supabase
        .from("tracks")
        .select(TRACK_COLUMNS)
        .ilike("style", style)
        .order("plays", { ascending: false })
        .limit(30);
      fail(error);
      return (data ?? []) as unknown as Track[];
    })(),
    getLatestTracks(14, { style }),
  ]);
  return { top, fresh };
}
