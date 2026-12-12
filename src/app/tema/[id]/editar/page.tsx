import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { EditTrackScreen } from "./edit-track-screen";

export default function EditarTemaPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <EditTrackScreen />
    </Suspense>
  );
}
