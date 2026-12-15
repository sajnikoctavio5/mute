"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { TrackForm } from "@/components/tracks/track-form";
import { getTrack, getVersions } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";

export default function SubirPage() {
  return (
    <Suspense fallback={<ScreenSkeleton />}>
      <Subir />
    </Suspense>
  );
}

function Subir() {
  const { ready, me } = useAccountGate();
  // /subir?version=<id>: versión nueva de un tema tuyo (para compararla A/B con la anterior).
  const versionId = useSearchParams().get("version");
  const root = useAsync(async () => {
    if (!versionId) return null;
    const [t, list] = await Promise.all([getTrack(versionId), getVersions(versionId)]);
    return t && !t.version_of && list.length ? { track: t, next: list.length + 1 } : null;
  }, [versionId]);

  // Sin cuenta también se carga todo: la cuenta se pide recién al tocar Publicar.
  if (!ready || (versionId && root.loading)) return <ScreenSkeleton />;
  const version = root.data && me && root.data.track.user_id === me.id ? root.data : null;

  return (
    <>
      <TopBar back title={version ? "Versión nueva" : "Subir"} right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            {version ? (
              <>
                Subí la <span className="text-primary">v{version.next}</span>
              </>
            ) : (
              <>
                Subí tu <span className="text-primary">beat</span>
              </>
            )}
          </h1>
          <p className="text-lead text-muted-foreground">
            {version ? "Mismo beat, mezcla nueva. Los datos ya vienen cargados." : "Beat o tema terminado. Cuantos más datos, más fácil te encuentran."}
          </p>
          {!me && (
            <p className="text-sm text-muted-foreground">
              Podés cargar todo sin cuenta. Al publicar te pedimos crear una, gratis, y no se pierde nada de lo que cargaste.
            </p>
          )}
        </header>
        <TrackForm key={version?.track.id ?? "nuevo"} versionOf={version?.track} nextVersion={version?.next} />
      </main>
    </>
  );
}
