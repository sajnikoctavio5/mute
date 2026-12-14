"use client";

import { useEffect, useRef, useState } from "react";
import WaveSurfer from "wavesurfer.js";

import { usePlayer, usePlayerTime, type PlayerTrack } from "@/components/player/player-provider";
import { cn } from "@/lib/utils";

/**
 * Forma de onda REAL del MP3, dibujada con wavesurfer.js.
 * wavesurfer solo dibuja y detecta toques/arrastres: el audio lo maneja el reproductor global,
 * así la música sigue sonando aunque cambies de pantalla.
 */
export function RealWaveform({
  track,
  queue,
  height = 72,
  className,
  onDuration,
}: {
  track: PlayerTrack;
  queue?: PlayerTrack[];
  height?: number;
  className?: string;
  /** Avisa la duración del tema apenas se dibuja la onda (sin reproducirlo). */
  onDuration?: (seconds: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wsRef = useRef<WaveSurfer | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const { current, play, seek } = usePlayer();
  const { time } = usePlayerTime();
  const isCurrent = current?.id === track.id;

  // Lo que pasa al tocar la onda: si es el tema que suena, salta; si no, arranca desde ahí.
  const onTapRef = useRef<(t: number) => void>(() => {});
  onTapRef.current = (t: number) => {
    if (isCurrent) seek(t);
    else play(track, queue, t);
  };
  const onDurationRef = useRef(onDuration);
  useEffect(() => {
    onDurationRef.current = onDuration;
  }, [onDuration]);

  useEffect(() => {
    if (!containerRef.current) return;
    setStatus("loading");
    const ws = WaveSurfer.create({
      container: containerRef.current,
      url: track.audioUrl,
      height,
      waveColor: "#3A3A3F",
      progressColor: "#FF4D2D",
      cursorWidth: 0,
      barWidth: 2,
      barGap: 2,
      barRadius: 1,
      barAlign: "bottom",
      normalize: true,
      dragToSeek: true,
      interact: true,
    });
    // Nunca reproduce por su cuenta
    ws.setVolume(0);
    ws.on("ready", (d) => {
      setStatus("ready");
      onDurationRef.current?.(d);
    });
    ws.on("error", () => setStatus("error"));
    ws.on("interaction", (t) => onTapRef.current(t));
    wsRef.current = ws;
    return () => {
      ws.destroy();
      wsRef.current = null;
    };
  }, [track.audioUrl, height]);

  // Sincroniza el progreso naranja con el reproductor global
  useEffect(() => {
    const ws = wsRef.current;
    if (!ws || status !== "ready") return;
    ws.setTime(isCurrent ? time : 0);
  }, [time, isCurrent, status]);

  return (
    <div className={cn("relative w-full", className)} style={{ height }}>
      <div ref={containerRef} className={cn("w-full transition-opacity duration-300", status === "ready" ? "opacity-100" : "opacity-0")} />
      {status === "loading" && (
        <div className="absolute inset-0 flex items-end gap-[2px]" aria-hidden>
          {Array.from({ length: 56 }, (_, i) => (
            <span key={i} className="flex-1 animate-pulse rounded-[1px] bg-elevated" style={{ height: "18%" }} />
          ))}
        </div>
      )}
      {status === "error" && (
        <p className="absolute inset-0 flex items-center text-xs text-muted-foreground">No se pudo dibujar la onda.</p>
      )}
    </div>
  );
}
