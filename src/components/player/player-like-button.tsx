"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Heart } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { getMyLike, setLike } from "@/lib/actions";
import { friendlyError } from "@/lib/format";
import { emitLike, useLikeEvents } from "@/lib/like-events";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/** Corazón de la barra de reproducción: like al tema que está sonando. */
export function PlayerLikeButton({ trackId, className }: { trackId: string; className?: string }) {
  const { requireAccount, session } = useAccountGate();
  const uid = session?.user.id;
  const mine = useAsync(() => (uid ? getMyLike(trackId, uid) : Promise.resolve(false)), [trackId, uid]);
  const liked = mine.data ?? false;
  const [busy, setBusy] = useState(false);

  // Si le dan like desde la pantalla del tema o el feed, el corazón de acá se actualiza.
  useLikeEvents("player", (e) => {
    if (e.trackId === trackId) mine.setData(() => e.liked);
  });

  async function toggle() {
    if (!uid || busy) return;
    const next = !liked;
    mine.setData(() => next);
    setBusy(true);
    try {
      await setLike(trackId, uid, next);
      emitLike({ trackId, liked: next, source: "player" });
    } catch (err) {
      mine.setData(() => !next);
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      aria-pressed={liked}
      aria-label={liked ? "Sacar like" : "Dar like"}
      onClick={() => requireAccount("like", () => void toggle())}
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-elevated",
        liked ? "text-primary" : "text-chip",
        className,
      )}
    >
      <motion.span
        key={String(liked)}
        initial={{ scale: liked ? 0.6 : 1 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 15 }}
      >
        <Heart className={cn("size-[18px]", liked && "fill-primary")} strokeWidth={1.5} />
      </motion.span>
    </button>
  );
}
