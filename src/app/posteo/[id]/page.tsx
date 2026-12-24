import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { PostScreen } from "./post-screen";

export default function PosteoPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <PostScreen />
    </Suspense>
  );
}
