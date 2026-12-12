"use client";

import Link from "next/link";
import { useState } from "react";
import { CloudDownload, CloudOff, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { friendlyError } from "@/lib/format";
import { removeOffline, saveOffline, useSavedTracks } from "@/lib/offline";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Guarda (o saca) el tema en el celu para escucharlo sin internet. No pide cuenta. */
export function SaveOfflineButton({ track, className }: { track: Track; className?: string }) {
  const saved = useSavedTracks();
  const isSaved = !!saved?.some((s) => s.track.id === track.id);
  const [busy, setBusy] = useState(false);

  async function toggle() {
    setBusy(true);
    try {
      if (isSaved) {
        await removeOffline(track);
        toast("Lo sacaste de Guardados.");
      } else {
        await saveOffline(track);
        toast.success("Guardado: lo podés escuchar sin internet.", {
          action: { label: "Ver", onClick: () => (window.location.href = "/guardados") },
        });
      }
    } catch (err) {
      toast.error(
        err instanceof Error && /QuotaExceeded|quota/i.test(err.name + err.message)
          ? "No hay espacio en el celu para guardarlo."
          : friendlyError(err),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Button variant="outline" onClick={toggle} disabled={busy || saved === null} aria-pressed={isSaved} className="flex-1">
        {busy ? <Loader2 className="animate-spin" /> : isSaved ? <CloudOff strokeWidth={1.5} /> : <CloudDownload strokeWidth={1.5} />}
        {isSaved ? "Sacar de guardados" : "Guardar sin conexión"}
      </Button>
      {isSaved && (
        <Button variant="ghost" asChild>
          <Link href="/guardados">Guardados</Link>
        </Button>
      )}
    </div>
  );
}
