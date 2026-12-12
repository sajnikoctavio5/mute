"use client";

import { useEffect, useState } from "react";

import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";

/*
  Temas guardados sin conexión.
  - El mp3 y la portada se guardan en la Cache Storage del navegador ("mute-saved-v1").
  - Los datos del tema (título, BPM, etc.) se guardan en localStorage, para listar sin internet.
  El service worker (public/sw.js) también busca primero en esta cache, así la onda se dibuja sin conexión.
*/

export const SAVED_CACHE = "mute-saved-v1";
const META_KEY = "mute:saved";
const EVENT = "mute:saved-changed";

export type SavedTrack = { track: Track; savedAt: string };

function readMeta(): SavedTrack[] {
  if (typeof window === "undefined") return [];
  try {
    return JSON.parse(localStorage.getItem(META_KEY) ?? "[]") as SavedTrack[];
  } catch {
    return [];
  }
}

function writeMeta(list: SavedTrack[]) {
  localStorage.setItem(META_KEY, JSON.stringify(list));
  window.dispatchEvent(new Event(EVENT));
}

export function offlineSupported() {
  return typeof window !== "undefined" && "caches" in window;
}

export function listSaved() {
  return readMeta().sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export function isSaved(id: string) {
  return readMeta().some((s) => s.track.id === id);
}

/** Descarga el mp3 (y la portada) al celu. Tira error si no hay espacio o conexión. */
export async function saveOffline(track: Track) {
  if (!offlineSupported()) throw new Error("Tu navegador no permite guardar sin conexión.");
  const cache = await caches.open(SAVED_CACHE);
  const audio = publicUrl("audio", track.audio_path);
  if (!audio) throw new Error("Este tema no tiene audio.");
  const res = await fetch(audio, { mode: "cors" });
  if (!res.ok) throw new Error("fetch failed");
  await cache.put(audio, res);
  const cover = publicUrl("covers", track.cover_path);
  if (cover) {
    try {
      const c = await fetch(cover, { mode: "cors" });
      if (c.ok) await cache.put(cover, c);
    } catch {
      /* la portada es opcional */
    }
  }
  writeMeta([{ track, savedAt: new Date().toISOString() }, ...readMeta().filter((s) => s.track.id !== track.id)]);
}

export async function removeOffline(track: Track) {
  if (offlineSupported()) {
    const cache = await caches.open(SAVED_CACHE);
    const audio = publicUrl("audio", track.audio_path);
    const cover = publicUrl("covers", track.cover_path);
    if (audio) await cache.delete(audio);
    if (cover) await cache.delete(cover);
  }
  writeMeta(readMeta().filter((s) => s.track.id !== track.id));
}

/** Si el audio está guardado, devuelve una URL local (blob:) para reproducir sin internet. */
export async function savedAudioUrl(url: string) {
  if (!offlineSupported() || !url) return null;
  try {
    const cache = await caches.open(SAVED_CACHE);
    const res = await cache.match(url);
    if (!res) return null;
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

/** Lista de guardados que se actualiza sola cuando guardás o sacás un tema. */
export function useSavedTracks() {
  const [list, setList] = useState<SavedTrack[] | null>(null);
  useEffect(() => {
    const update = () => setList(listSaved());
    update();
    window.addEventListener(EVENT, update);
    window.addEventListener("storage", update);
    return () => {
      window.removeEventListener(EVENT, update);
      window.removeEventListener("storage", update);
    };
  }, []);
  return list;
}

/** ¿Hay internet? (se actualiza al perder o recuperar la conexión) */
export function useOnline() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, []);
  return online;
}
