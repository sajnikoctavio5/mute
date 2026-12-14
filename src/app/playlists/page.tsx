"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Lock, Plus } from "lucide-react";
import { motion } from "framer-motion";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { PlaylistForm } from "@/components/playlists/playlist-form";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getUserPlaylists } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";

/** Tus playlists: todas las que armaste, públicas y privadas, con su tapa o mosaico. */
export default function PlaylistsPage() {
  const router = useRouter();
  const { session, ready, requireAccount } = useAccountGate();
  const uid = session?.user.id;
  const lists = useAsync(
    () => (uid ? getUserPlaylists(uid) : Promise.resolve([])),
    [uid],
  );
  const [creating, setCreating] = useState(false);

  return (
    <>
      <TopBar back title="Playlists" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-6 pb-10 lg:max-w-5xl">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-3">
            <h1 className="font-display-expanded text-title">
              Tus <span className="text-primary">playlists</span>
            </h1>
            <p className="text-lead text-muted-foreground">
              Juntá beats por estilo, por proyecto o por lo que quieras.
            </p>
          </div>
          <Button
            onClick={() => requireAccount("playlist", () => setCreating(true))}
          >
            <Plus strokeWidth={2} /> Nueva playlist
          </Button>
        </header>

        {!ready || (uid && lists.loading) ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="aspect-square rounded-md bg-card" />
            ))}
          </div>
        ) : !uid ? (
          <EmptyState
            title="Entrá para armar tus playlists."
            action={
              <Button onClick={() => requireAccount("playlist")}>Entrar</Button>
            }
          />
        ) : lists.error ? (
          <ErrorState message={lists.error} onRetry={lists.reload} />
        ) : (lists.data ?? []).length === 0 ? (
          <EmptyState
            title="Todavía no armaste ninguna."
            action={
              <Button variant="outline" onClick={() => setCreating(true)}>
                <Plus strokeWidth={1.5} /> Crear la primera
              </Button>
            }
          >
            También podés sumar un tema desde su página o desde el feed con el
            botón +.
          </EmptyState>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {(lists.data ?? []).map((p, i) => (
              <motion.div
                key={p.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: Math.min(i, 8) * 0.04 }}
              >
                <Link
                  href={`/playlist/${p.id}`}
                  className="group flex flex-col gap-2.5"
                >
                  <PlaylistCover
                    playlist={p}
                    covers={(p.preview ?? []).map(
                      (r) => r.track?.cover_path ?? null,
                    )}
                    className="w-full transition-colors group-hover:border-wave"
                  />
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="truncate text-[15px] font-semibold">
                      {p.name}
                    </span>
                    <span className="data flex items-center gap-1 text-[11px] text-muted-foreground">
                      {!p.is_public && (
                        <Lock
                          className="size-3"
                          strokeWidth={1.5}
                          aria-label="Privada"
                        />
                      )}
                      {p.items?.[0]?.count ?? 0} temas
                    </span>
                  </span>
                </Link>
              </motion.div>
            ))}
          </div>
        )}
      </main>
      {uid && (
        <PlaylistForm
          open={creating}
          onOpenChange={setCreating}
          uid={uid}
          onSaved={(id) => router.push(`/playlist/${id}`)}
        />
      )}
    </>
  );
}
