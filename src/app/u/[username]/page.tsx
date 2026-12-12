import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { ProfileScreen } from "./profile-screen";

export default function ProfilePage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <ProfileScreen />
    </Suspense>
  );
}
