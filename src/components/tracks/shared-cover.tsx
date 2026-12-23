"use client";

import { ViewTransition, type ReactNode } from "react";

/*
  La tapa "viaja" del feed a la página del tema (y vuelve): las dos llevan el mismo nombre de transición
  y el navegador anima el cambio de lugar y tamaño. Funciona con la View Transitions API (Chrome, Edge y
  Safari 18 o más nuevo); donde no existe, la página cambia como siempre.

  Para que el viaje pase, la página del tema tiene que dibujar la tapa en el mismo momento en que se
  navega, antes de terminar de cargar el resto: por eso se recuerda acá la tapa de cada tema que se vio.
*/
const seen = new Map<string, { title: string; coverUrl: string | null }>();

export function rememberCover(trackId: string, title: string, coverUrl: string | null) {
  seen.set(trackId, { title, coverUrl });
}

/** La tapa de un tema que ya se vio en esta sesión (undefined si no se vio). */
export function peekCover(trackId: string) {
  return seen.get(trackId);
}

export function SharedCover({ trackId, children }: { trackId: string; children: ReactNode }) {
  return (
    <ViewTransition name={`tapa-${trackId}`} share="tapa" default="none">
      {children}
    </ViewTransition>
  );
}
