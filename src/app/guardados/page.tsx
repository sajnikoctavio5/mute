"use client";

import Link from "next/link";
import { useMemo } from "react";
import { CloudOff, Trash2, WifiOff } from "lucide-react";
import { toast } from "sonner";

import { TopBar } from "@/components/layout/top-bar";
import { toPlayerTrack } from "@/components/player/player-provider";
import { EmptyState } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { offlineSupported, removeOffline, useOnline, useSavedTracks } from "@/lib/offline";

export default function GuardadosPage() {
  const saved = useSavedTracks();
  const online = useOnline();
  const queue = useMemo(() => (saved ?? []).map((s) => toPlayerTrack(s.track)), [saved]);

  return (
    <>
      <TopBar back title="Guardados" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-6 pb-10">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Sin <span className="text-primary">conexión</span>
          </h1>
          <p className="text-lead text-muted-foreground">
            Los temas que guardaste en este celu. Suenan aunque no tengas internet.
          </p>
          {!online && (
            <p className="flex items-center gap-2 self-start rounded-md border border-border px-3 py-2 text-sm text-chip">
              <WifiOff className="size-4 text-primary" strokeWidth={1.5} /> Estás sin internet: acá tenés lo guardado.
            </p>
          )}
        </header>

        {saved === null ? (
          <Skeleton className="h-28 rounded-lg bg-card" />
        ) : !offlineSupported() ? (
          <EmptyState title="Tu navegador no permite guardar temas.">Probá con Chrome o Safari actualizados.</EmptyState>
        ) : saved.length === 0 ? (
          <EmptyState
            title="Todavía no guardaste nada."
            action={
              <Button variant="outline" asChild>
                <Link href="/">Buscar temas</Link>
              </Button>
            }
          >
            Entrá a un tema y tocá “Guardar sin conexión”.
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-3">
            {saved.map(({ track }, i) => (
              <div key={track.id} className="flex flex-col gap-1.5">
                <TrackCard track={track} queue={queue} index={i} />
                <button
                  type="button"
                  className="inline-flex items-center gap-1.5 self-end px-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                  onClick={async () => {
                    await removeOffline(track);
                    toast("Lo sacaste de Guardados.");
                  }}
                >
                  <Trash2 className="size-3.5" strokeWidth={1.5} /> Sacar
                </button>
              </div>
            ))}
            <p className="flex items-center gap-2 pt-2 text-xs text-muted-foreground">
              <CloudOff className="size-3.5" strokeWidth={1.5} /> Ocupan lugar en tu celu. Si borrás los datos del navegador, se van.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
