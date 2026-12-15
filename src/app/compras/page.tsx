import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { PurchasesScreen } from "./purchases-screen";

export default function ComprasPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <PurchasesScreen />
    </Suspense>
  );
}
