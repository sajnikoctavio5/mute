import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { SellerScreen } from "./seller-screen";

export default function VenderPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <SellerScreen />
    </Suspense>
  );
}
