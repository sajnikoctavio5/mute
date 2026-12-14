import type { Metadata } from "next";
import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { getShareTrack } from "@/lib/server-data";

import { TrackScreen } from "./track-screen";

/** Título y descripción del link al compartir: "Tell me what · @octavios en MUTE". */
export async function generateMetadata({ params }: PageProps<"/tema/[id]">): Promise<Metadata> {
  const { id } = await params;
  const track = await getShareTrack(id);
  if (!track) return { title: "Tema" };
  const who = track.profile?.username ? ` · @${track.profile.username}` : "";
  const facts = [track.style, track.bpm ? `${track.bpm} BPM` : null, track.musical_key].filter(Boolean).join(" · ");
  const description = `${facts ? `${facts}. ` : ""}Escuchalo y dejale feedback.`;
  return {
    title: `${track.title}${who}`,
    description,
    openGraph: { type: "music.song", title: `${track.title}${who} en MUTE`, description, siteName: "MUTE", locale: "es_AR" },
    twitter: { card: "summary_large_image", title: `${track.title}${who} en MUTE`, description },
  };
}

export default function TrackPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <TrackScreen />
    </Suspense>
  );
}
