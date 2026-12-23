import type { Metadata } from "next";
import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { NewStoryScreen } from "./new-story-screen";

export const metadata: Metadata = { title: "Nueva historia" };

export default function NuevaHistoriaPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <NewStoryScreen />
    </Suspense>
  );
}
