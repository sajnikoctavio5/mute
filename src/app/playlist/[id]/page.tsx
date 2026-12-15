import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { PlaylistScreen } from "./playlist-screen";

export default function PlaylistPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <PlaylistScreen />
    </Suspense>
  );
}
