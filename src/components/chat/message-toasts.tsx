"use client";

import { Suspense, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { useActivity, useActivityEvents } from "@/lib/activity";
import { supabase } from "@/lib/supabase";

/** Aviso arriba cuando te llega un mensaje y no estás en ese chat (como el banner de Instagram). */
export function MessageToasts() {
  return (
    <Suspense fallback={null}>
      <Listener />
    </Suspense>
  );
}

function Listener() {
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const pathname = usePathname();
  const router = useRouter();
  const names = useRef(new Map<string, string>());
  // Mantiene la conexión en tiempo real aunque la pantalla no tenga barra arriba.
  useActivity(uid);

  useActivityEvents(
    (e) => {
      if (e.kind !== "message" || e.type !== "INSERT" || e.message.recipient_id !== uid) return;
      const m = e.message;
      if (pathname === `/mensajes/${m.conversation_id}` || pathname === "/mensajes") return;
      const show = (name: string) =>
        toast(`@${name}`, {
          description: m.body ? (m.body.length > 80 ? `${m.body.slice(0, 80)}…` : m.body) : "Te mandó un tema",
          action: { label: "Ver", onClick: () => router.push(`/mensajes/${m.conversation_id}`) },
        });
      const known = names.current.get(m.sender_id);
      if (known) return show(known);
      void supabase
        .from("profiles")
        .select("username")
        .eq("id", m.sender_id)
        .maybeSingle()
        .then(({ data }) => {
          const name = (data?.username as string | undefined) ?? "alguien";
          names.current.set(m.sender_id, name);
          show(name);
        });
    },
    [uid, pathname, router],
  );

  return null;
}
