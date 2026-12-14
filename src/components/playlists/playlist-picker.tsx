"use client";

import {
  createContext,
  useCallback,
  useContext,
  useState,
  type ReactNode,
} from "react";
import { Check, Loader2, Lock, Plus } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { PlaylistForm } from "@/components/playlists/playlist-form";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { addToPlaylist, removeFromPlaylist } from "@/lib/actions";
import { friendlyError } from "@/lib/format";
import { getPlaylistsWithTrack, getUserPlaylists } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

type PickerTrack = { id: string; title: string };
const PickerContext = createContext<(track: PickerTrack) => void>(() => {});

/** Abre la hoja "Agregar a playlist" para un tema (pide cuenta si no hay). */
export function useAddToPlaylist() {
  return useContext(PickerContext);
}

/** Una sola hoja para toda la app: la abren el feed, la página del tema y el reproductor. */
export function PlaylistPickerProvider({ children }: { children: ReactNode }) {
  const { requireAccount } = useAccountGate();
  const [track, setTrack] = useState<PickerTrack | null>(null);
  const open = useCallback(
    (t: PickerTrack) => requireAccount("playlist", () => setTrack(t)),
    [requireAccount],
  );
  return (
    <PickerContext.Provider value={open}>
      {children}
      <PickerSheet track={track} onClose={() => setTrack(null)} />
    </PickerContext.Provider>
  );
}

function PickerSheet({
  track,
  onClose,
}: {
  track: PickerTrack | null;
  onClose: () => void;
}) {
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const open = !!track && !!uid;
  const lists = useAsync(
    () => (open ? getUserPlaylists(uid!) : Promise.resolve([])),
    [open, uid],
  );
  const inside = useAsync(
    () =>
      open
        ? getPlaylistsWithTrack(uid!, track!.id)
        : Promise.resolve(new Set<string>()),
    [open, uid, track?.id],
  );
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  async function toggle(playlistId: string) {
    if (!track) return;
    const has = inside.data?.has(playlistId) ?? false;
    setBusyId(playlistId);
    try {
      if (has) await removeFromPlaylist(playlistId, track.id);
      else await addToPlaylist(playlistId, track.id);
      inside.setData((s) => {
        const next = new Set(s ?? []);
        if (has) next.delete(playlistId);
        else next.add(playlistId);
        return next;
      });
      const name =
        lists.data?.find((p) => p.id === playlistId)?.name ?? "la playlist";
      toast.success(has ? `Lo sacaste de ${name}.` : `Agregado a ${name}.`);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <>
      <Drawer open={open && !creating} onOpenChange={(o) => !o && onClose()}>
        <DrawerContent className="mx-auto max-h-[85dvh] max-w-lg">
          <DrawerHeader className="items-start gap-2 px-gutter pt-6 text-left">
            <DrawerTitle className="font-display-expanded text-left text-2xl">
              Agregar a playlist
            </DrawerTitle>
            <DrawerDescription className="truncate text-left">
              {track?.title}
            </DrawerDescription>
          </DrawerHeader>
          <div className="flex flex-col gap-1 overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-elevated"
            >
              <span className="flex size-12 items-center justify-center rounded-md border border-dashed border-wave text-primary">
                <Plus className="size-5" strokeWidth={1.5} />
              </span>
              <span className="text-sm font-semibold">Nueva playlist</span>
            </button>
            {lists.loading ? (
              [0, 1].map((i) => (
                <Skeleton key={i} className="h-16 bg-elevated" />
              ))
            ) : lists.error ? (
              <ErrorState message={lists.error} onRetry={lists.reload} />
            ) : (lists.data ?? []).length === 0 ? (
              <EmptyState title="Todavía no tenés playlists.">
                Creá la primera y sumá este tema.
              </EmptyState>
            ) : (
              (lists.data ?? []).map((p) => {
                const has = inside.data?.has(p.id) ?? false;
                return (
                  <button
                    key={p.id}
                    type="button"
                    disabled={busyId === p.id}
                    onClick={() => void toggle(p.id)}
                    aria-pressed={has}
                    className="flex items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-elevated"
                  >
                    <PlaylistCover
                      playlist={p}
                      covers={(p.preview ?? []).map(
                        (r) => r.track?.cover_path ?? null,
                      )}
                      className="w-12"
                    />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-semibold">
                        {p.name}
                      </span>
                      <span className="data flex items-center gap-1 text-[11px] text-muted-foreground">
                        {!p.is_public && (
                          <Lock className="size-3" strokeWidth={1.5} />
                        )}
                        {p.items?.[0]?.count ?? 0} temas
                      </span>
                    </span>
                    <span
                      className={cn(
                        "flex size-6 items-center justify-center rounded-xs border",
                        has
                          ? "border-primary bg-primary text-white"
                          : "border-wave",
                      )}
                    >
                      {busyId === p.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : has ? (
                        <Check className="size-3.5" strokeWidth={2} />
                      ) : null}
                    </span>
                  </button>
                );
              })
            )}
            <Button variant="outline" className="mt-3" onClick={onClose}>
              Listo
            </Button>
          </div>
        </DrawerContent>
      </Drawer>
      {uid && (
        <PlaylistForm
          open={creating}
          onOpenChange={setCreating}
          uid={uid}
          onSaved={(id) => {
            lists.reload();
            void toggle(id);
          }}
        />
      )}
    </>
  );
}
