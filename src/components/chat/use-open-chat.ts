"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState } from "react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { startConversation } from "@/lib/chat";
import { friendlyError } from "@/lib/format";

/** Abre el chat con alguien (lo crea si no existía). Pide cuenta si no hay sesión. */
export function useOpenChat() {
  const router = useRouter();
  const { requireAccount } = useAccountGate();
  const [opening, setOpening] = useState(false);

  const open = useCallback(
    (userId: string) =>
      requireAccount("mensajes", async () => {
        setOpening(true);
        try {
          const id = await startConversation(userId);
          router.push(`/mensajes/${id}`);
        } catch (err) {
          toast.error(friendlyError(err));
        } finally {
          setOpening(false);
        }
      }),
    [requireAccount, router],
  );

  return { open, opening };
}
