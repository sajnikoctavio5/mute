"use client";

import { supabase } from "@/lib/supabase";
import type { LyricMode } from "@/lib/ia-prompts";

async function token() {
  const { data } = await supabase.auth.getSession();
  const t = data.session?.access_token;
  if (!t) throw new Error("Necesitás entrar a tu cuenta.");
  return t;
}

async function read<T>(res: Response): Promise<T> {
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "La IA no respondió. Intentá de nuevo.");
  return json;
}

export type LyricContext = { title: string; bpm: number | null; key: string | null; style: string | null; mood: string | null };

/** Ayuda para escribir la letra sobre un beat. */
export async function askLyrics(modo: LyricMode, letra: string, pedido: string, tema: LyricContext) {
  const res = await fetch("/api/ia/letra", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${await token()}` },
    body: JSON.stringify({ modo, letra, pedido, tema }),
  });
  return (await read<{ text: string }>(res)).text;
}

/** Bytes del mp3 que se mandan para etiquetar (~1:30 a 128 kbps). */
const SLICE = 1.5 * 1024 * 1024;

/**
 * Sugerencia de estilo y mood. Manda solo un pedazo del medio del mp3 (no el archivo entero):
 * el mp3 se puede cortar en cualquier lado y se sigue escuchando.
 */
export async function suggestTags(file: File, titulo: string, bpm: string) {
  const start = file.size > SLICE ? Math.floor(Math.min(file.size * 0.3, file.size - SLICE)) : 0;
  const form = new FormData();
  form.append("audio", file.slice(start, start + SLICE, "audio/mpeg"), "pedazo.mp3");
  form.append("titulo", titulo);
  form.append("bpm", bpm);
  const res = await fetch("/api/ia/etiquetas", { method: "POST", headers: { Authorization: `Bearer ${await token()}` }, body: form });
  return read<{ style: string | null; mood: string | null }>(res);
}
