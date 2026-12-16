import { gainFor } from "@/lib/loudness";
import { supabase } from "@/lib/supabase";

/*
  Volumen medido de cada tema (LUFS), pedido a la base de a tandas y guardado en memoria.
  Si la base todavía no tiene la columna loudness_lufs, se deja de pedir y todo suena como siempre.
*/

const cache = new Map<string, number | null>();
let available = true;

/*
  Volumen general (la perilla VOL del reproductor de compu), de 0 a 1. Se guarda en el navegador.
  En el celu manda el volumen del teléfono, así que queda en 1.
*/
let master = 1;
if (typeof window !== "undefined") {
  const saved = Number(window.localStorage?.getItem("mute-volume"));
  if (saved >= 0 && saved <= 1 && window.localStorage?.getItem("mute-volume") != null) master = saved;
}
export function getMasterVolume() {
  return master;
}
export function setMasterVolume(v: number) {
  master = Math.min(1, Math.max(0, v));
  try {
    window.localStorage.setItem("mute-volume", String(master));
  } catch {}
}

/** Ganancia ya conocida para un tema (1 si todavía no se sabe o no se midió), por el volumen general. */
export function knownGain(id: string) {
  return gainFor(cache.get(id)) * master;
}

/** Trae lo que falte de estos temas. Nunca tira error. */
export async function loadLoudness(ids: string[]) {
  if (!available) return;
  const missing = [...new Set(ids)].filter((id) => id && !cache.has(id)).slice(0, 100);
  if (!missing.length) return;
  for (const id of missing) cache.set(id, null); // para no pedirlos dos veces a la vez
  const { data, error } = await supabase.from("tracks").select("id,loudness_lufs").in("id", missing);
  if (error) {
    if (/loudness_lufs/.test(error.message)) available = false;
    for (const id of missing) cache.delete(id);
    return;
  }
  for (const row of (data ?? []) as { id: string; loudness_lufs: number | string | null }[]) {
    cache.set(row.id, row.loudness_lufs == null ? null : Number(row.loudness_lufs));
  }
}
