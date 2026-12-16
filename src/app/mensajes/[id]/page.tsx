import { Suspense } from "react";

import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";

import { ChatScreen } from "./chat-screen";

export default function ChatPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <ChatScreen />
    </Suspense>
  );
}
