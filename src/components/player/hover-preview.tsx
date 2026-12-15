"use client";

import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";

import { usePlayer, type PlayerTrack } from "@/components/player/player-provider";
import { knownGain, loadLoudness } from "@/lib/loudness-cache";
import { Equalizer } from "@/components/tracks/equalizer";
import { cn } from "@/lib/utils";

/*
  Preescucha en la compu: dejás el mouse quieto sobre una tapa y a los 0,7 s suena un pedazo del tema
  (desde un poco antes de la mitad, unos 12 s, con entrada y salida suaves). No cuenta como play,
  no toca la cola y no suena si ya hay un tema sonando. Solo con mouse: en el celu no hay "pasar por encima".
*/

const DELAY_MS = 700;
const LENGTH_MS = 12000;
const PREVIEW_VOLUME = 0.7;

let el: HTMLAudioElement | null = null;
let owner: symbol | null = null;
let fadeTimer: ReturnType<typeof setInterval> | null = null;
const listeners = new Set<() => void>();

function audio() {
  if (!el) {
    el = new Audio();
    el.preload = "auto";
  }
  return el;
}

function fadeTo(target: number, ms: number, done?: () => void) {
  const a = audio();
  if (fadeTimer) clearInterval(fadeTimer);
  const steps = Math.max(1, Math.round(ms / 40));
  const from = a.volume;
  let i = 0;
  fadeTimer = setInterval(() => {
    i++;
    a.volume = Math.min(1, Math.max(0, from + ((target - from) * i) / steps));
    if (i >= steps) {
      if (fadeTimer) clearInterval(fadeTimer);
      fadeTimer = null;
      done?.();
    }
  }, 40);
}

function stop(who: symbol) {
  if (owner !== who) return;
  owner = null;
  listeners.forEach((l) => l());
  fadeTo(0, 250, () => {
    if (owner) return; // ya arrancó otra preescucha
    const a = audio();
    a.pause();
    a.removeAttribute("src");
    a.load();
  });
}

function start(who: symbol, track: PlayerTrack) {
  const a = audio();
  owner = who;
  listeners.forEach((l) => l());
  if (fadeTimer) clearInterval(fadeTimer);
  a.volume = 0;
  a.src = track.audioUrl;
  a.addEventListener(
    "loadedmetadata",
    () => {
      if (owner !== who) return;
      // Un poco antes de la mitad suele estar el estribillo o la parte más arriba del beat.
      if (Number.isFinite(a.duration)) a.currentTime = Math.min(a.duration * 0.35, 45);
      void a
        .play()
        .then(() => fadeTo(PREVIEW_VOLUME * knownGain(track.id), 400))
        // El navegador no deja sonar nada hasta que tocaste algo en la página: en ese caso no pasa nada.
        .catch(() => stop(who));
    },
    { once: true },
  );
}

/** Para la tapa de un tema: handlers del mouse y si está sonando su preescucha. */
export function useHoverPreview(track: PlayerTrack) {
  const { isPlaying } = usePlayer();
  const me = useRef(Symbol("preescucha"));
  const wait = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cut = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [active, setActive] = useState(false);

  useEffect(() => {
    const id = me.current;
    const sync = () => setActive(owner === id);
    listeners.add(sync);
    return () => {
      listeners.delete(sync);
      if (wait.current) clearTimeout(wait.current);
      if (cut.current) clearTimeout(cut.current);
      stop(id);
    };
  }, []);

  // Si arranca el reproductor, la preescucha se corta.
  useEffect(() => {
    if (isPlaying) stop(me.current);
  }, [isPlaying]);

  const onPointerEnter = useCallback(
    (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || isPlaying || !track.audioUrl) return;
      void loadLoudness([track.id]);
      wait.current = setTimeout(() => {
        start(me.current, track);
        cut.current = setTimeout(() => stop(me.current), LENGTH_MS);
      }, DELAY_MS);
    },
    [isPlaying, track],
  );

  const onPointerLeave = useCallback(() => {
    if (wait.current) clearTimeout(wait.current);
    if (cut.current) clearTimeout(cut.current);
    stop(me.current);
  }, []);

  return { active, onPointerEnter, onPointerLeave };
}

/** Cartelito que aparece sobre la tapa mientras suena la preescucha. */
export function PreviewBadge({ active, className }: { active: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "pointer-events-none absolute bottom-2 left-2 z-10 flex items-center gap-1.5 rounded-xs bg-background/85 px-1.5 py-1 text-[10px] font-medium tracking-wide text-primary uppercase backdrop-blur-sm transition-opacity duration-200",
        active ? "opacity-100" : "opacity-0",
        className,
      )}
    >
      <Equalizer playing={active} />
      Preescucha
    </span>
  );
}
