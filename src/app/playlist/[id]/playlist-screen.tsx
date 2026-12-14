"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  Lock,
  MoreHorizontal,
  Pencil,
  Share2,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { useAiHelp } from "@/components/ai/ai-help";
import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { TopBar } from "@/components/layout/top-bar";
import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { PlaylistForm } from "@/components/playlists/playlist-form";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import {
  deletePlaylist,
  removeFromPlaylist,
  reorderPlaylist,
} from "@/lib/actions";
import { friendlyError } from "@/lib/format";
import { getPlaylist } from "@/lib/queries";
import { shareLink } from "@/lib/share";
import { removeOwnFile } from "@/lib/storage";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

/** Una playlist: tapa, nombre, descripción, quién la armó y sus temas. El dueño la edita, ordena y borra. */
export function PlaylistScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const ayuda = useAiHelp();
  const { session, isAdmin } = useAccountGate();
  const { data, loading, error, reload, setData } = useAsync(
    () => getPlaylist(id),
    [id],
  );
  const { current, isPlaying, play, toggle } = usePlayer();
  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const uid = session?.user.id;
  const playlist = data?.playlist;
  const tracks = useMemo(() => data?.tracks ?? [], [data]);
  const queue = useMemo(() => tracks.map(toPlayerTrack), [tracks]);
  const isOwner = !!uid && playlist?.user_id === uid;
  const playingHere = !!current && queue.some((t) => t.id === current.id);
  const covers = tracks.slice(0, 4).map((t) => t.cover_path);

  function playAll() {
    if (playingHere) return toggle();
    if (queue[0]) play(queue[0], queue);
  }

  function setTracks(next: Track[]) {
    setData((d) => (d ? { ...d, tracks: next } : d));
  }

  async function remove(track: Track) {
    if (!playlist) return;
    const before = tracks;
    setTracks(tracks.filter((t) => t.id !== track.id));
    try {
      await removeFromPlaylist(playlist.id, track.id);
      toast(`Sacaste “${track.title}”.`);
    } catch (err) {
      setTracks(before);
      toast.error(friendlyError(err));
    }
  }

  async function move(index: number, dir: -1 | 1) {
    if (!playlist) return;
    const to = index + dir;
    if (to < 0 || to >= tracks.length) return;
    const before = tracks;
    const next = [...tracks];
    [next[index], next[to]] = [next[to], next[index]];
    setTracks(next);
    try {
      await reorderPlaylist(
        playlist.id,
        next.map((t) => t.id),
      );
    } catch (err) {
      setTracks(before);
      toast.error(friendlyError(err));
    }
  }

  async function removePlaylist() {
    if (!playlist || !uid) return;
    try {
      await deletePlaylist(playlist.id);
      await removeOwnFile(
        "covers",
        playlist.cover_path,
        uid,
        !isOwner && isAdmin,
      );
      toast.success("Playlist borrada.");
      router.replace("/playlists");
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  return (
    <>
      <TopBar
        back
        title="Playlist"
        right={
          playlist ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Más opciones">
                  <MoreHorizontal strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                {playlist.is_public && (
                  <DropdownMenuItem
                    onClick={() =>
                      shareLink(playlist.name, `/playlist/${playlist.id}`)
                    }
                  >
                    <Share2 strokeWidth={1.5} /> Compartir
                  </DropdownMenuItem>
                )}
                {isOwner && (
                  <DropdownMenuItem onClick={() => setEditing(true)}>
                    <Pencil strokeWidth={1.5} /> Editar
                  </DropdownMenuItem>
                )}
                {(isOwner || isAdmin) && (
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 strokeWidth={1.5} /> Borrar playlist
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={ayuda.open}>
                  <Sparkles strokeWidth={1.5} /> Ayuda con IA
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="size-10" />
          )
        }
      />

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-4 pb-10 lg:max-w-5xl lg:px-8 lg:pt-8">
        {loading ? (
          <div className="flex flex-col gap-6">
            <Skeleton className="aspect-square w-[70%] max-w-[300px] self-center rounded-md bg-card" />
            <Skeleton className="h-10 w-2/3 bg-card" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !playlist ? (
          <EmptyState
            title="Esta playlist no existe o es privada."
            action={
              <Button variant="outline" asChild>
                <Link href="/">Volver al inicio</Link>
              </Button>
            }
          />
        ) : (
          <>
            <motion.section
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex flex-col gap-6 sm:flex-row sm:items-end"
            >
              <PlaylistCover
                playlist={playlist}
                covers={covers}
                big
                className="mx-auto w-[70%] max-w-[300px] sm:mx-0 sm:w-56"
              />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <span className="section-label flex items-center gap-1.5">
                  {!playlist.is_public && (
                    <Lock className="size-3" strokeWidth={1.5} />
                  )}
                  {playlist.is_public ? "Playlist" : "Playlist privada"}
                </span>
                <h1 className="font-display-expanded text-title break-words">
                  {playlist.name}
                </h1>
                {playlist.description && (
                  <p className="text-[15px] leading-relaxed whitespace-pre-line text-chip">
                    {playlist.description}
                  </p>
                )}
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  {playlist.owner && (
                    <Link
                      href={`/u/${playlist.owner.username}`}
                      className="font-medium text-chip hover:underline"
                    >
                      @{playlist.owner.username}
                    </Link>
                  )}
                  <span className="text-wave">·</span>
                  <span className="data text-xs">
                    {tracks.length} {tracks.length === 1 ? "tema" : "temas"}
                  </span>
                </div>
                {tracks.length > 0 && (
                  <div className="flex items-center gap-3 pt-1">
                    <PlayButton
                      size="lg"
                      playing={playingHere && isPlaying}
                      label={
                        playingHere && isPlaying
                          ? "Pausar la playlist"
                          : "Reproducir la playlist"
                      }
                      onClick={playAll}
                    />
                    {isOwner && (
                      <Button
                        variant="outline"
                        onClick={() => setEditing(true)}
                      >
                        <Pencil strokeWidth={1.5} /> Editar
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </motion.section>

            {tracks.length === 0 ? (
              <EmptyState
                title="Todavía no tiene temas."
                action={
                  <Button variant="outline" asChild>
                    <Link href="/">Buscar temas</Link>
                  </Button>
                }
              >
                {isOwner
                  ? "Entrá a un tema y tocá “Agregar a playlist”, o usá el + del feed."
                  : "Pronto va a tener temas."}
              </EmptyState>
            ) : (
              <ol className="flex flex-col gap-3">
                {tracks.map((t, i) => (
                  <li key={t.id} className="flex flex-col gap-1.5">
                    <TrackCard track={t} queue={queue} index={i} />
                    {isOwner && (
                      <div className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                        <button
                          type="button"
                          disabled={i === 0}
                          onClick={() => void move(i, -1)}
                          aria-label={`Subir ${t.title}`}
                          className="flex size-8 items-center justify-center rounded-sm hover:bg-card hover:text-foreground disabled:opacity-30"
                        >
                          <ArrowUp className="size-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          disabled={i === tracks.length - 1}
                          onClick={() => void move(i, 1)}
                          aria-label={`Bajar ${t.title}`}
                          className="flex size-8 items-center justify-center rounded-sm hover:bg-card hover:text-foreground disabled:opacity-30"
                        >
                          <ArrowDown className="size-3.5" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => void remove(t)}
                          className="inline-flex h-8 items-center gap-1 rounded-sm px-2 hover:bg-card hover:text-foreground"
                        >
                          <X className="size-3.5" strokeWidth={1.5} /> Sacar
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            )}

            {isOwner && uid && (
              <PlaylistForm
                open={editing}
                onOpenChange={setEditing}
                uid={uid}
                playlist={playlist}
                covers={covers}
                onSaved={() => reload()}
              />
            )}
            <ConfirmDialog
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
              destructive
              title="¿Borrar esta playlist?"
              description={`Se borra “${playlist.name}”. Los temas no se tocan.`}
              confirmLabel="Borrar"
              onConfirm={removePlaylist}
            />
          </>
        )}
      </main>
    </>
  );
}
