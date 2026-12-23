"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { Cover } from "@/components/tracks/cover";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { getTracksByUser, searchTracks } from "@/lib/queries";
import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";

/** Hoja para elegir un tema y mandarlo en el chat: primero los tuyos, y se puede buscar cualquiera. */
export function ShareTrackSheet({
  open,
  onOpenChange,
  onPick,
  title = "Mandar un tema",
  description = "Se escucha directo desde el chat.",
  onlyPublic = false,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onPick: (track: Track) => void;
  title?: string;
  description?: string;
  /** No ofrece los temas privados propios. */
  onlyPublic?: boolean;
}) {
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const [q, setQ] = useState("");
  const [mine, setMine] = useState<Track[]>([]);
  const [found, setFound] = useState<Track[] | null>(null);

  useEffect(() => {
    if (!open || !uid) return;
    getTracksByUser(uid)
      .then((t) => setMine(t as Track[]))
      .catch(() => setMine([]));
  }, [open, uid]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      searchTracks({ q: term })
        .then((r) => alive && setFound(r))
        .catch(() => alive && setFound([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  const searching = q.trim().length >= 2;
  const results = searching ? found : null;
  const list = (results ?? mine).filter((t) => !onlyPublic || !t.is_private);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="items-start gap-1 px-gutter pt-5 text-left">
          <DrawerTitle className="font-heading text-left text-xl">{title}</DrawerTitle>
          <DrawerDescription className="text-left">{description}</DrawerDescription>
        </DrawerHeader>
        <div className="flex max-h-[60vh] min-h-[40vh] flex-col px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <label className="mb-2 flex h-11 shrink-0 items-center gap-2.5 rounded-md bg-elevated px-3 text-sm">
            <Search className="size-4 text-muted-foreground" strokeWidth={1.5} />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar un tema"
              className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
            />
          </label>
          {!results && <span className="section-label px-1 pt-2 pb-1">Tus temas</span>}
          <div className="flex flex-col overflow-y-auto">
            {list.map((t) => (
              <button
                key={t.id}
                type="button"
                className="flex items-center gap-3 rounded-sm px-1 py-2 text-left transition-colors hover:bg-card"
                onClick={() => {
                  onPick(t);
                  onOpenChange(false);
                }}
              >
                <Cover id={t.id} title={t.title} src={publicUrl("covers", t.cover_path)} alt="" className="size-11 rounded-sm" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{t.title}</span>
                  <span className="data truncate text-xs text-muted-foreground">
                    @{t.profile?.username ?? "anónimo"}
                    {t.bpm ? ` · ${t.bpm} bpm` : ""}
                    {t.musical_key ? ` · ${t.musical_key}` : ""}
                  </span>
                </span>
              </button>
            ))}
            {!list.length && (
              <p className="px-1 py-3 text-sm text-muted-foreground">{results ? "No encontramos temas con eso." : "Todavía no subiste temas. Buscá uno arriba."}</p>
            )}
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
