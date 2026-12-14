"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { useAccountGate } from "@/components/auth/account-gate";
import { ProfilePageSkeleton as ScreenSkeleton } from "@/components/tracks/screen-skeleton";

/** /perfil lleva a tu perfil público (o a entrar, si no tenés cuenta). */
export default function MiPerfilPage() {
  const router = useRouter();
  const { ready, session, me } = useAccountGate();

  useEffect(() => {
    if (!ready) return;
    if (me) router.replace(`/u/${me.username}`);
    else router.replace(session ? "/perfil/completar" : "/entrar");
  }, [ready, session, me, router]);

  return <ScreenSkeleton />;
}
