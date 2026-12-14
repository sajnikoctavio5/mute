"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { registerAudioElement } from "@/lib/audio-fx";
import { isSaved, savedAudioUrl } from "@/lib/offline";
import { publicUrl, supabase } from "@/lib/supabase";
import type { Track } from "@/lib/types";

export type PlayerTrack = {
  id: string;
  title: string;
  username: string;
  coverUrl: string | null;
  audioUrl: string;
};

export function toPlayerTrack(t: Track): PlayerTrack {
  return {
    id: t.id,
    title: t.title,
    username: t.profile?.username ?? "anónimo",
    coverUrl: publicUrl("covers", t.cover_path),
    audioUrl: publicUrl("audio", t.audio_path) ?? "",
  };
}

type PlayerState = {
  current: PlayerTrack | null;
  isPlaying: boolean;
  /** Reproduce un tema. `queue` es la lista que sigue sonando después; `startAt` en segundos. */
  play: (track: PlayerTrack, queue?: PlayerTrack[], startAt?: number) => void;
  toggle: () => void;
  /** Si el tema ya es el actual, pausa/reanuda; si no, lo reproduce. */
  playOrToggle: (track: PlayerTrack, queue?: PlayerTrack[]) => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  hasNext: boolean;
};

type TimeState = { time: number; duration: number };

const PlayerContext = createContext<PlayerState | null>(null);
// El tiempo va en un contexto aparte: cambia 4 veces por segundo y así no re-dibuja toda la app.
const TimeContext = createContext<TimeState>({ time: 0, duration: 0 });

// "v2": la versión vieja anotaba el tema como escuchado aunque el pedido nunca salía,
// así que con la clave vieja esos temas no se volvían a contar en esa pestaña.
const PLAYED_KEY = "mute:played:v2";

function readPlayed(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(PLAYED_KEY) ?? "[]");
  } catch {
    return [];
  }
}

const pending = new Set<string>();

/** Cuenta un play por tema y por sesión del navegador. Se anota recién cuando la base confirma. */
function countPlayOnce(id: string) {
  if (pending.has(id) || readPlayed().includes(id)) return;
  pending.add(id);
  supabase.rpc("increment_play", { p_track: id }).then(({ error }) => {
    pending.delete(id);
    if (error) {
      console.warn("No se pudo contar el play", error.message);
      return;
    }
    try {
      sessionStorage.setItem(PLAYED_KEY, JSON.stringify([...readPlayed(), id]));
    } catch {
      /* sessionStorage no disponible: no pasa nada */
    }
  });
}

export function PlayerProvider({ children }: { children: ReactNode }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [current, setCurrent] = useState<PlayerTrack | null>(null);
  const [queue, setQueue] = useState<PlayerTrack[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [time, setTime] = useState({ time: 0, duration: 0 });

  // Refs para leer el estado más nuevo dentro de los listeners del <audio>
  const stateRef = useRef({ current, queue });
  stateRef.current = { current, queue };

  const blobUrl = useRef<string | null>(null);
  const loadId = useRef(0);

  const load = useCallback((track: PlayerTrack, startAt = 0) => {
    const audio = audioRef.current;
    if (!audio) return;
    setCurrent(track);
    setTime({ time: startAt, duration: 0 });
    const id = ++loadId.current;
    const start = (src: string) => {
      if (id !== loadId.current) return; // ya se pidió otro tema
      audio.src = src;
      if (startAt > 0) {
        audio.addEventListener("loadedmetadata", () => (audio.currentTime = startAt), { once: true });
      }
      void audio.play().catch(() => setIsPlaying(false));
    };
    if (blobUrl.current) {
      URL.revokeObjectURL(blobUrl.current);
      blobUrl.current = null;
    }
    // Si el tema está guardado sin conexión, suena desde el celu (no gasta datos y anda sin internet).
    // Si no, se arranca en el mismo toque: el iPhone no deja reproducir después de una espera.
    if (!isSaved(track.id)) return start(track.audioUrl);
    void savedAudioUrl(track.audioUrl).then((local) => {
      blobUrl.current = local;
      start(local ?? track.audioUrl);
    });
  }, []);

  const next = useCallback(() => {
    const { current: cur, queue: q } = stateRef.current;
    if (!cur) return;
    const i = q.findIndex((t) => t.id === cur.id);
    const nextTrack = i >= 0 ? q[i + 1] : undefined;
    if (nextTrack) load(nextTrack);
  }, [load]);

  const prev = useCallback(() => {
    const audio = audioRef.current;
    const { current: cur, queue: q } = stateRef.current;
    if (!audio || !cur) return;
    // Como en cualquier reproductor: si ya avanzó, vuelve al principio del tema
    if (audio.currentTime > 3) {
      audio.currentTime = 0;
      return;
    }
    const i = q.findIndex((t) => t.id === cur.id);
    const prevTrack = i > 0 ? q[i - 1] : undefined;
    if (prevTrack) load(prevTrack);
    else audio.currentTime = 0;
  }, [load]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;
    // El sinte 3D puede pasar este audio por sus efectos (filtro, eco, volumen).
    registerAudioElement(audio);

    const onTime = () => setTime({ time: audio.currentTime, duration: audio.duration || 0 });
    const onPlay = () => setIsPlaying(true);
    const onPause = () => setIsPlaying(false);
    const onPlaying = () => {
      const cur = stateRef.current.current;
      if (cur) countPlayOnce(cur.id);
    };
    const onEnded = () => {
      setIsPlaying(false);
      next();
    };

    audio.addEventListener("timeupdate", onTime);
    audio.addEventListener("loadedmetadata", onTime);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("playing", onPlaying);
    audio.addEventListener("ended", onEnded);
    return () => {
      audio.pause();
      audio.removeEventListener("timeupdate", onTime);
      audio.removeEventListener("loadedmetadata", onTime);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("playing", onPlaying);
      audio.removeEventListener("ended", onEnded);
      registerAudioElement(null);
      audioRef.current = null;
    };
  }, [next]);

  const play = useCallback(
    (track: PlayerTrack, q?: PlayerTrack[], startAt?: number) => {
      setQueue(q && q.length ? q : [track]);
      load(track, startAt);
    },
    [load],
  );

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.current) return;
    if (audio.paused) void audio.play().catch(() => setIsPlaying(false));
    else audio.pause();
  }, []);

  const playOrToggle = useCallback(
    (track: PlayerTrack, q?: PlayerTrack[]) => {
      if (stateRef.current.current?.id === track.id) toggle();
      else play(track, q);
    },
    [play, toggle],
  );

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = seconds;
    setTime((t) => ({ ...t, time: seconds }));
  }, []);

  // Controles en la pantalla bloqueada del celu (Media Session)
  useEffect(() => {
    if (!("mediaSession" in navigator) || !current) return;
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: `@${current.username}`,
      album: "MUTE",
      artwork: current.coverUrl ? [{ src: current.coverUrl, sizes: "512x512" }] : [],
    });
    navigator.mediaSession.setActionHandler("play", toggle);
    navigator.mediaSession.setActionHandler("pause", toggle);
    navigator.mediaSession.setActionHandler("nexttrack", next);
    navigator.mediaSession.setActionHandler("previoustrack", prev);
    navigator.mediaSession.setActionHandler("seekto", (d) => {
      if (d.seekTime != null) seek(d.seekTime);
    });
  }, [current, toggle, next, prev, seek]);

  const hasNext = useMemo(() => {
    if (!current) return false;
    const i = queue.findIndex((t) => t.id === current.id);
    return i >= 0 && i < queue.length - 1;
  }, [current, queue]);

  const value = useMemo<PlayerState>(
    () => ({ current, isPlaying, play, toggle, playOrToggle, next, prev, seek, hasNext }),
    [current, isPlaying, play, toggle, playOrToggle, next, prev, seek, hasNext],
  );

  return (
    <PlayerContext.Provider value={value}>
      <TimeContext.Provider value={time}>{children}</TimeContext.Provider>
    </PlayerContext.Provider>
  );
}

export function usePlayer() {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error("usePlayer tiene que usarse dentro de <PlayerProvider>");
  return ctx;
}

export function usePlayerTime() {
  return useContext(TimeContext);
}
