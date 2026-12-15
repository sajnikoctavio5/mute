"use client";

import Link from "next/link";
import { GitBranch, Plus } from "lucide-react";

import { SectionHeader } from "@/components/mute/section-header";
import { toPlayerTrack, usePlayer, usePlayerTime } from "@/components/player/player-provider";
import { Button } from "@/components/ui/button";
import { haptic } from "@/lib/haptics";
import { getVersions } from "@/lib/queries";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const label = (t: Track, i: number) => t.version_label?.trim() || (i === 0 ? "Original" : `v${i + 1}`);

/**
  Versiones del mismo beat: chips para ir a cada una y un botón A/B que cambia entre esta versión y la
  anterior en el mismo segundo, para comparar la mezcla sin perder el lugar.
*/
export function VersionsAB({ track, isOwner }: { track: Track; isOwner: boolean }) {
  const rootId = track.version_of ?? track.id;
  const versions = useAsync(() => getVersions(rootId), [rootId]);
  const { current, isPlaying, play } = usePlayer();
  const { time } = usePlayerTime();

  const list = versions.data ?? [];
  // Si la base todavía no tiene versiones, getVersions devuelve vacío y no se muestra nada.
  if (!list.length) return null;
  const idx = list.findIndex((t) => t.id === track.id);
  const other = list.length > 1 ? list[idx > 0 ? idx - 1 : 1] : null;

  if (!other) {
    if (!isOwner) return null;
    return (
      <Button variant="outline" className="self-start" asChild>
        <Link href={`/subir?version=${rootId}`}>
          <GitBranch strokeWidth={1.5} /> Subir versión nueva
        </Link>
      </Button>
    );
  }

  const a = other; // la otra (normalmente la anterior)
  const b = track; // la que estás viendo
  const sides = [
    { key: "A", t: a, i: list.indexOf(a) },
    { key: "B", t: b, i: idx },
  ] as const;
  const playingId = current?.id;
  const comparing = playingId === a.id || playingId === b.id;

  function pick(t: Track) {
    // Mismo segundo en la otra versión (si ya sonaba alguna de las dos); si no, desde el principio.
    const at = comparing ? time : 0;
    haptic(8);
    play(toPlayerTrack(t), undefined, at);
  }

  return (
    <section className="flex flex-col gap-4">
      <SectionHeader label="Versiones" title="Compará A / B" />
      <div className="flex flex-wrap gap-1.5">
        {list.map((t, i) => (
          <Link
            key={t.id}
            href={`/tema/${t.id}`}
            className={cn(
              "data rounded-full border px-3 py-1 text-xs transition-colors",
              t.id === track.id ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:text-chip",
            )}
          >
            {label(t, i)}
          </Link>
        ))}
        {isOwner && (
          <Link
            href={`/subir?version=${rootId}`}
            className="data flex items-center gap-1 rounded-full border border-dashed border-border px-3 py-1 text-xs text-muted-foreground hover:text-chip"
          >
            <Plus className="size-3" strokeWidth={1.5} /> Nueva
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Comparar versiones">
        {sides.map(({ key, t, i }) => {
          const on = playingId === t.id && isPlaying;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => pick(t)}
              className={cn(
                "flex items-center gap-3 rounded-md border px-4 py-3 text-left transition-colors active:scale-[0.98]",
                on ? "border-primary bg-primary/10" : "border-border bg-card hover:border-chip/40",
              )}
            >
              <span
                className={cn(
                  "font-display-expanded flex size-9 shrink-0 items-center justify-center rounded-sm text-lg",
                  on ? "bg-primary text-primary-foreground" : "bg-elevated text-muted-foreground",
                )}
              >
                {key}
              </span>
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{label(t, i)}</span>
                <span className="data text-[11px] text-muted-foreground">{t.id === track.id ? "esta" : "la otra"}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-xs text-muted-foreground">Tocá A o B mientras suena: cambia de versión en el mismo segundo.</p>
    </section>
  );
}
