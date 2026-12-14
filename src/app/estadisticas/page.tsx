import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { StatsScreen } from "./stats-screen";

export default function EstadisticasPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <StatsScreen />
    </Suspense>
  );
}
