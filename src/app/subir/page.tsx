"use client";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { TrackForm } from "@/components/tracks/track-form";

export default function SubirPage() {
  const { ready, me } = useAccountGate();

  // Sin cuenta también se carga todo: la cuenta se pide recién al tocar Publicar.
  if (!ready) return <ScreenSkeleton />;

  return (
    <>
      <TopBar back title="Subir" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Subí tu <span className="text-primary">beat</span>
          </h1>
          <p className="text-lead text-muted-foreground">Beat o tema terminado. Cuantos más datos, más fácil te encuentran.</p>
          {!me && (
            <p className="text-sm text-muted-foreground">
              Podés cargar todo sin cuenta. Al publicar te pedimos crear una, gratis, y no se pierde nada de lo que cargaste.
            </p>
          )}
        </header>
        <TrackForm />
      </main>
    </>
  );
}
