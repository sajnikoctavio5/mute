import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error(
    "Faltan NEXT_PUBLIC_SUPABASE_URL y NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local (ver .env.example).",
  );
}

/** URL del proyecto y clave pública (las usa la subida con barra de progreso). */
export const SUPABASE_URL = url;
export const SUPABASE_KEY = key;

/** Cliente de Supabase para el navegador (clave pública: solo puede lo que permite RLS). */
export const supabase = createClient(url, key, {
  auth: { persistSession: true, autoRefreshToken: true },
});

/** URL pública de un archivo de Storage. Si ya es una URL completa, la devuelve tal cual. */
export function publicUrl(bucket: "audio" | "covers", path: string | null | undefined) {
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
