import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { TrackScreen } from "./track-screen";

export default function TrackPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <TrackScreen />
    </Suspense>
  );
}
