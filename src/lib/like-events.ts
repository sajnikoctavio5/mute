"use client";

import { useEffect, useRef } from "react";

/**
 * Aviso de "le diste o le sacaste like a un tema", para que la pantalla del tema, el feed
 * y la barra de reproducción muestren lo mismo sin recargar.
 */
export type LikeEvent = { trackId: string; liked: boolean; source: string };

const EVENT = "mute:like";

export function emitLike(detail: LikeEvent) {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent<LikeEvent>(EVENT, { detail }));
}

/** Escucha los likes que se dan en otras partes de la página (ignora los de `source`). */
export function useLikeEvents(source: string, onLike: (e: LikeEvent) => void) {
  const cb = useRef(onLike);
  useEffect(() => {
    cb.current = onLike;
  });
  useEffect(() => {
    const handler = (ev: Event) => {
      const detail = (ev as CustomEvent<LikeEvent>).detail;
      if (detail && detail.source !== source) cb.current(detail);
    };
    window.addEventListener(EVENT, handler);
    return () => window.removeEventListener(EVENT, handler);
  }, [source]);
}
