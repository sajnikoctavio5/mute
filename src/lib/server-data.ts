import { cacheLife } from "next/cache";

/*
  Lecturas desde el servidor para las vistas previas al compartir (WhatsApp, Instagram, X).
  Usan la clave pública (la misma del navegador): solo leen lo que la base deja leer a cualquiera.
  Nunca piden la ciudad de un perfil (es privada).
*/

const URL_BASE = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const USERNAME = /^[a-z0-9_.]{3,24}$/;

export type ShareTrack = {
  id: string;
  title: string;
  bpm: number | null;
  musical_key: string | null;
  style: string | null;
  mood: string | null;
  cover_path: string | null;
  profile: { username: string; display_name: string | null; role: string | null } | null;
};

export type ShareProfile = {
  username: string;
  display_name: string | null;
  role: string | null;
  bio: string | null;
  styles: string[] | null;
  avatar_url: string | null;
  tracks: number;
};

async function rest<T>(path: string): Promise<{ rows: T[]; count: number | null }> {
  if (!URL_BASE || !KEY) return { rows: [], count: null };
  try {
    const res = await fetch(`${URL_BASE}/rest/v1/${path}`, {
      headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, Prefer: "count=exact" },
    });
    if (!res.ok) return { rows: [], count: null };
    const range = res.headers.get("content-range");
    const count = range ? Number(range.split("/")[1]) : null;
    return { rows: (await res.json()) as T[], count: Number.isFinite(count) ? count : null };
  } catch {
    return { rows: [], count: null };
  }
}

/** Datos de un tema para su tarjeta al compartir. Se guardan en caché unos minutos. */
export async function getShareTrack(id: string): Promise<ShareTrack | null> {
  "use cache";
  cacheLife("minutes");
  if (!UUID.test(id)) return null;
  const select =
    "id,title,bpm,musical_key,style,mood,cover_path,profile:profiles!tracks_user_id_fkey(username,display_name,role)";
  const { rows } = await rest<ShareTrack>(`tracks?id=eq.${id}&select=${encodeURIComponent(select)}&limit=1`);
  return rows[0] ?? null;
}

/** Datos de un perfil para su tarjeta al compartir (sin ciudad). */
export async function getShareProfile(username: string): Promise<ShareProfile | null> {
  "use cache";
  cacheLife("minutes");
  const u = username.toLowerCase();
  if (!USERNAME.test(u)) return null;
  const { rows } = await rest<Omit<ShareProfile, "tracks"> & { id: string }>(
    `profiles?username=eq.${u}&select=id,username,display_name,role,bio,styles,avatar_url&limit=1`,
  );
  const p = rows[0];
  if (!p) return null;
  const { count } = await rest<{ id: string }>(`tracks?user_id=eq.${p.id}&select=id&limit=1`);
  return {
    username: p.username,
    display_name: p.display_name,
    role: p.role,
    bio: p.bio,
    styles: p.styles,
    avatar_url: p.avatar_url,
    tracks: count ?? 0,
  };
}

/** URL pública de una portada en Storage. */
export function coverUrl(path: string | null) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return `${URL_BASE}/storage/v1/object/public/covers/${path.split("/").map(encodeURIComponent).join("/")}`;
}

/**
 * Baja una imagen para dibujarla dentro de la tarjeta. Solo JPG o PNG (lo que entiende el
 * generador de imágenes); si no, devuelve null y se usa la tapa tipográfica.
 */
export async function imageAsDataUrl(url: string | null) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !/image\/(jpeg|png)/.test(type)) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 4_000_000) return null;
    return `data:${type.split(";")[0]};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

export function roleLabel(role: string | null) {
  return role === "productor" ? "productor" : role === "artista" ? "artista" : role === "ambos" ? "productor y artista" : null;
}
