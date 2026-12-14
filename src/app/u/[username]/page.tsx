import type { Metadata } from "next";
import { Suspense } from "react";

import { ProfilePageSkeleton } from "@/components/tracks/screen-skeleton";
import { getShareProfile, roleLabel } from "@/lib/server-data";

import { ProfileScreen } from "./profile-screen";

/** Título y descripción del link de un perfil al compartir. */
export async function generateMetadata({ params }: PageProps<"/u/[username]">): Promise<Metadata> {
  const { username } = await params;
  const profile = await getShareProfile(decodeURIComponent(username));
  if (!profile) return { title: "Perfil" };
  const name = profile.display_name || profile.username;
  const role = roleLabel(profile.role);
  const description = [
    role ? `${role[0].toUpperCase()}${role.slice(1)}` : null,
    `${profile.tracks} ${profile.tracks === 1 ? "tema" : "temas"} en MUTE`,
  ]
    .filter(Boolean)
    .join(" · ");
  return {
    title: `${name} (@${profile.username})`,
    description: `${description}. Escuchá sus temas y dejale feedback.`,
    openGraph: { type: "profile", title: `${name} (@${profile.username}) en MUTE`, description, siteName: "MUTE", locale: "es_AR" },
    twitter: { card: "summary_large_image", title: `${name} (@${profile.username}) en MUTE`, description },
  };
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<ProfilePageSkeleton />}>
      <ProfileScreen />
    </Suspense>
  );
}
