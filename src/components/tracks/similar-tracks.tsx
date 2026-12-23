"use client";

import { useMemo } from "react";

import { SectionHeader } from "@/components/mute/section-header";
import { toPlayerTrack } from "@/components/player/player-provider";
import { TrackCard } from "@/components/tracks/track-card";
import { getSimilarTracks } from "@/lib/queries";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

/** "Temas parecidos": mismo estilo y BPM cercano, abajo de la página del tema. */
export function SimilarTracks({ track }: { track: Track }) {
  const similar = useAsync(
    () => getSimilarTracks(track),
    [track.id, track.style, track.bpm, track.musical_key, track.mood],
  );
  const list = useMemo(() => similar.data ?? [], [similar.data]);
  const queue = useMemo(() => list.map(toPlayerTrack), [list]);
  if (!list.length) return null;

  const why = [track.style, track.bpm ? `cerca de ${track.bpm} BPM` : null].filter(Boolean).join(" · ");
  return (
    <section className="flex flex-col gap-5 sm:gap-8 lg:pl-[calc(360px+3rem)]">
      <SectionHeader label="Si te gustó este" title="Temas parecidos" lead={why || undefined} />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {list.map((t, i) => (
          <TrackCard key={t.id} track={t} queue={queue} index={i} />
        ))}
      </div>
    </section>
  );
}
