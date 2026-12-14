"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Check, Download, Flag, Heart, MessageCircle, MoreHorizontal, Pencil, Plus, Share2, ShoppingBag, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { ContactSheet } from "@/components/social/contact-sheet";
import { ReportDialog } from "@/components/social/report-dialog";
import { deleteTrack, getMyLike, getMyRating, getTrackStats, rateTrack, setLike } from "@/lib/actions";
import { SaveOfflineButton } from "@/components/tracks/save-offline-button";
import { ownMasterUrl, removeOwnFile } from "@/lib/storage";
import { addToCart, getCartFormats, removeFromCart, type Format } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { TopBar } from "@/components/layout/top-bar";
import { SectionHeader } from "@/components/mute/section-header";
import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { RealWaveform } from "@/components/player/real-waveform";
import { toPlayerTrack, usePlayer, usePlayerTime } from "@/components/player/player-provider";
import { Comments } from "@/components/tracks/comments";
import { Cover } from "@/components/tracks/cover";
import { StarsInput } from "@/components/tracks/stars";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, formatPrice, priceLabel, formatStars, formatTime, friendlyError, timeAgo } from "@/lib/format";
import { getTrack } from "@/lib/queries";
import { shareLink } from "@/lib/share";
import { useAsync } from "@/lib/use-async";

export function TrackScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: track, loading, error, reload, setData } = useAsync(() => getTrack(id), [id]);
  const { requireAccount, session, isAdmin } = useAccountGate();
  const { current, isPlaying, playOrToggle } = usePlayer();
  const { time, duration } = usePlayerTime();
  const [zoom, setZoom] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const uid = session?.user.id;
  const mine = useAsync(
    async () => (uid ? { liked: await getMyLike(id, uid), stars: await getMyRating(id, uid) } : { liked: false, stars: null }),
    [id, uid],
  );
  const liked = mine.data?.liked ?? false;
  const myStars = mine.data?.stars ?? null;

  const pt = useMemo(() => (track ? toPlayerTrack(track) : null), [track]);
  const isCurrent = !!pt && current?.id === pt.id;
  const isOwner = !!uid && track?.user_id === uid;

  async function toggleLike() {
    if (!uid || !track) return;
    const next = !liked;
    mine.setData((m) => ({ stars: m?.stars ?? null, liked: next }));
    setData((t) => (t ? { ...t, likes_count: Math.max(0, t.likes_count + (next ? 1 : -1)) } : t));
    try {
      await setLike(track.id, uid, next);
    } catch (err) {
      mine.setData((m) => ({ stars: m?.stars ?? null, liked: !next }));
      setData((t) => (t ? { ...t, likes_count: Math.max(0, t.likes_count + (next ? -1 : 1)) } : t));
      toast.error(friendlyError(err));
    }
  }

  async function rate(stars: number) {
    if (!uid || !track) return;
    if (isOwner) return toast("No podés calificar tu propio tema.");
    const prev = myStars;
    mine.setData((m) => ({ liked: m?.liked ?? false, stars }));
    try {
      await rateTrack(track.id, uid, stars);
      const stats = await getTrackStats(track.id);
      if (stats) setData((t) => (t ? { ...t, ...stats } : t));
      toast.success(prev == null ? "¡Gracias por calificar!" : "Calificación actualizada.");
    } catch (err) {
      mine.setData((m) => ({ liked: m?.liked ?? false, stars: prev }));
      toast.error(friendlyError(err));
    }
  }

  const cart = useAsync(() => (uid ? getCartFormats(uid, id) : Promise.resolve([] as Format[])), [id, uid]);
  const inCartFormats = cart.data ?? [];

  async function toggleCart(format: Format) {
    if (!uid || !track) return;
    const inCart = inCartFormats.includes(format);
    cart.setData((f) => (inCart ? (f ?? []).filter((x) => x !== format) : [...(f ?? []), format]));
    try {
      if (inCart) await removeFromCart(uid, track.id, format);
      else {
        await addToCart(uid, track.id, format);
        toast.success(`${format.toUpperCase()} agregado al carrito.`);
      }
    } catch (err) {
      cart.reload();
      toast.error(friendlyError(err));
    }
  }

  /** El dueño baja su propio archivo de venta (WAV si hay, si no MP3) con un link temporal. */
  async function downloadMaster() {
    if (!track) return;
    const path = track.master_wav_path ?? track.master_mp3_path;
    if (!path) return toast("Este beat no tiene archivo de venta cargado.");
    try {
      const ext = path.endsWith(".wav") ? "wav" : "mp3";
      window.location.href = await ownMasterUrl(path, `${track.title}.${ext}`);
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  async function removeTrack() {
    if (!track || !uid) return;
    try {
      await deleteTrack(track.id);
      // Limpieza de archivos (el dueño en su carpeta; un admin puede borrar en cualquiera).
      await removeOwnFile("audio", track.audio_path, uid, !isOwner && isAdmin);
      await removeOwnFile("covers", track.cover_path, uid, !isOwner && isAdmin);
      await removeOwnFile("masters", track.master_mp3_path, uid, !isOwner && isAdmin);
      await removeOwnFile("masters", track.master_wav_path, uid, !isOwner && isAdmin);
      toast.success("Tema borrado.");
      router.replace(isOwner ? "/perfil" : "/");
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  return (
    <>
      <TopBar
        back
        title="Tema"
        right={
          track ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Más opciones">
                  <MoreHorizontal strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => shareLink(track.title, `/tema/${track.id}`)}>
                  <Share2 strokeWidth={1.5} /> Compartir
                </DropdownMenuItem>
                {isOwner && (
                  <DropdownMenuItem onClick={() => router.push(`/tema/${track.id}/editar`)}>
                    <Pencil strokeWidth={1.5} /> Editar
                  </DropdownMenuItem>
                )}
                {(isOwner || isAdmin) && (
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                    <Trash2 strokeWidth={1.5} /> Borrar tema
                  </DropdownMenuItem>
                )}
                {!isOwner && (
                  <DropdownMenuItem variant="destructive" onClick={() => requireAccount("denunciar", () => setReportOpen(true))}>
                    <Flag strokeWidth={1.5} /> Denunciar
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="size-10" />
          )
        }
      />

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-section px-gutter pt-4 lg:max-w-6xl lg:px-8 lg:pt-8">
        {loading ? (
          <div className="flex flex-col items-center gap-6">
            <Skeleton className="aspect-square w-[80%] max-w-[340px] rounded-lg bg-card" />
            <Skeleton className="h-10 w-2/3 bg-card" />
            <Skeleton className="h-24 w-full bg-card" />
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !track || !pt ? (
          <EmptyState
            title="Este tema no existe o lo borraron."
            action={
              <Button variant="outline" asChild>
                <Link href="/">Volver al inicio</Link>
              </Button>
            }
          />
        ) : (
          <>
            {/* ---------- Portada + datos (en compu: portada fija a la izquierda, datos a la derecha) ---------- */}
            <section className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start lg:gap-12">
              <motion.button
                type="button"
                onClick={() => pt.coverUrl && setZoom(true)}
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto w-[80%] max-w-[340px] lg:sticky lg:top-24 lg:mx-0 lg:w-full lg:max-w-none"
                aria-label={pt.coverUrl ? "Ver portada en pantalla completa" : "Sin portada"}
              >
                <Cover src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-full rounded-lg" iconSize="size-16" />
              </motion.button>

              <div className="flex min-w-0 flex-col gap-7">
                <div className="flex flex-col gap-3">
                  <h1 className="font-display-expanded text-title break-words">{track.title}</h1>
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Link href={`/u/${pt.username}`} className="font-medium text-chip hover:underline">
                      @{pt.username}
                    </Link>
                    <span className="text-wave">·</span>
                    <span className="data text-xs">{timeAgo(track.created_at)}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {track.style && <Tag>{track.style}</Tag>}
                    {track.mood && <Tag>{track.mood}</Tag>}
                    {track.bpm && <Tag mono>{track.bpm} BPM</Tag>}
                    {track.musical_key && <Tag mono>{track.musical_key}</Tag>}
                    {track.price_ars != null ? (
                      <Tag mono className="border-primary/60 text-primary">
                        {priceLabel(track)}
                      </Tag>
                    ) : (
                      <Tag mono>FREE</Tag>
                    )}
                  </div>
                </div>

                {/* ---------- Reproductor con onda real ---------- */}
                <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-5">
                  <RealWaveform track={pt} height={84} />
                  <div className="flex items-center gap-4">
                    <PlayButton size="lg" playing={isCurrent && isPlaying} onClick={() => playOrToggle(pt)} />
                    <div className="data flex flex-1 justify-between text-xs text-muted-foreground">
                      <span className={isCurrent ? "text-chip" : undefined}>{isCurrent ? formatTime(time) : "00:00"}</span>
                      <span>{isCurrent && duration ? formatTime(duration) : "—"}</span>
                    </div>
                  </div>
                </div>

                {/* ---------- Formatos a la venta ---------- */}
                {track.price_ars != null && (
                  <div className="flex flex-col gap-2">
                    <span className="section-label text-muted-foreground">A la venta</span>
                    <div className="grid grid-cols-2 gap-2">
                      {([
                        ["mp3", track.price_mp3_ars],
                        ["wav", track.price_wav_ars],
                      ] as const)
                        .filter(([, p]) => p != null)
                        .map(([format, p]) => {
                          const inCart = inCartFormats.includes(format);
                          const content = (
                            <>
                              <span className="flex flex-col items-start gap-0.5">
                                <span className="data text-xs text-muted-foreground">{format.toUpperCase()}</span>
                                <span className="data text-sm font-medium text-primary">{formatPrice(p!)}</span>
                              </span>
                              {!isOwner &&
                                (inCart ? (
                                  <Check className="size-4 text-primary" strokeWidth={2} />
                                ) : (
                                  <Plus className="size-4 text-chip" strokeWidth={1.5} />
                                ))}
                            </>
                          );
                          const box = "flex items-center justify-between rounded-md border bg-card px-4 py-3 text-left";
                          return isOwner ? (
                            <div key={format} className={cn(box, "border-border")}>
                              {content}
                            </div>
                          ) : (
                            <button
                              key={format}
                              type="button"
                              aria-pressed={inCart}
                              aria-label={`${inCart ? "Sacar del" : "Agregar al"} carrito el ${format.toUpperCase()}`}
                              onClick={() => requireAccount("comprar", () => void toggleCart(format))}
                              className={cn(
                                box,
                                "transition-colors",
                                inCart ? "border-primary/60" : "border-border hover:border-wave",
                              )}
                            >
                              {content}
                            </button>
                          );
                        })}
                    </div>
                    {!isOwner && (
                      <p className="text-xs text-muted-foreground">
                        {inCartFormats.length ? (
                          <>
                            Está en tu carrito.{" "}
                            <Link href="/carrito" className="text-chip underline underline-offset-2">
                              Ver carrito
                            </Link>
                          </>
                        ) : (
                          "Tocá un formato para sumarlo al carrito."
                        )}
                      </p>
                    )}
                  </div>
                )}

                {/* ---------- Acciones ---------- */}
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <Button
                    variant="outline"
                    aria-pressed={liked}
                    aria-label={liked ? "Sacar like" : "Dar like"}
                    className={cn(liked && "border-primary/60 text-primary hover:text-primary")}
                    onClick={() => requireAccount("like", toggleLike)}
                  >
                    <motion.span key={String(liked)} initial={{ scale: liked ? 0.6 : 1 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 15 }}>
                      <Heart strokeWidth={1.5} className={cn("size-4", liked && "fill-primary")} />
                    </motion.span>
                    <span className="data">{formatNumber(track.likes_count)}</span>
                  </Button>
                  <Button variant="outline" onClick={() => shareLink(track.title, `/tema/${track.id}`)}>
                    <Share2 strokeWidth={1.5} /> Compartir
                  </Button>
                  {isOwner ? (
                    <Button variant="outline" onClick={() => router.push(`/tema/${track.id}/editar`)}>
                      <Pencil strokeWidth={1.5} /> Editar
                    </Button>
                  ) : (
                    <Button variant="outline" onClick={() => requireAccount("contactar", () => setContactOpen(true))}>
                      <MessageCircle strokeWidth={1.5} /> Contactar
                    </Button>
                  )}
                  {track.price_ars != null ? (
                    isOwner ? (
                      <Button variant="outline" onClick={() => void downloadMaster()}>
                        <Download strokeWidth={1.5} /> Tu archivo
                      </Button>
                    ) : (
                      <Button variant="outline" asChild className={cn(inCartFormats.length > 0 && "border-primary/60 text-primary hover:text-primary")}>
                        <Link href="/carrito">
                          <ShoppingBag strokeWidth={1.5} /> <span className="data">{inCartFormats.length ? "Carrito" : priceLabel(track)}</span>
                        </Link>
                      </Button>
                    )
                  ) : track.allow_download ? (
                    <Button variant="outline" asChild>
                      <a href={`${pt.audioUrl}?download=${encodeURIComponent(`${track.title}.mp3`)}`}>
                        <Download strokeWidth={1.5} /> Descargar
                      </a>
                    </Button>
                  ) : (
                    <Button variant="outline" disabled title="El productor no habilitó la descarga">
                      <Download strokeWidth={1.5} /> Sin descarga
                    </Button>
                  )}
                  <SaveOfflineButton track={track} className="col-span-2 sm:col-span-4" />
                </div>

                {/* ---------- Calificación ---------- */}
                <div className="flex items-center justify-between gap-4 border-y border-border py-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="section-label">Puntaje</span>
                    <span className="data text-lg font-medium">
                      {formatStars(track.avg_stars)}
                      <span className="text-xs text-muted-foreground"> / 5 · {formatNumber(track.ratings_count)} votos</span>
                    </span>
                  </div>
                  {isOwner ? (
                    <span className="text-right text-xs text-muted-foreground">Tu tema: lo califican los demás</span>
                  ) : (
                    <div className="flex flex-col items-end gap-1">
                      <StarsInput value={myStars ?? 0} onSelect={(n) => requireAccount("calificar", () => void rate(n))} />
                      {myStars != null && <span className="data text-[11px] text-muted-foreground">Tu voto: {myStars}</span>}
                    </div>
                  )}
                </div>
              </div>
            </section>

            {/* ---------- Comentarios (en compu, alineados con la columna de datos) ---------- */}
            <section id="comentarios" className="flex scroll-mt-20 flex-col gap-8 lg:pl-[calc(360px+3rem)]">
              <SectionHeader label="Feedback" title="Comentarios" />
              <Comments trackId={track.id} />
            </section>

            {/* Portada a pantalla completa */}
            <Dialog open={zoom} onOpenChange={setZoom}>
              <DialogContent
                showCloseButton={false}
                className="max-w-[min(92vw,640px)] border-none bg-transparent p-0 shadow-none ring-0"
              >
                <DialogTitle className="sr-only">Portada de {track.title}</DialogTitle>
                {pt.coverUrl && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-full rounded-lg" />
                )}
                <DialogClose asChild>
                  <Button variant="secondary" size="icon" className="mx-auto" aria-label="Cerrar">
                    <X />
                  </Button>
                </DialogClose>
              </DialogContent>
            </Dialog>

            <ContactSheet userId={track.user_id} open={contactOpen} onOpenChange={setContactOpen} />
            <ReportDialog target={{ type: "track", id: track.id }} open={reportOpen} onOpenChange={setReportOpen} />
            <ConfirmDialog
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
              destructive
              title="¿Borrar este tema?"
              description={`Se borra “${track.title}” con sus likes, puntajes y comentarios. No se puede deshacer.`}
              confirmLabel="Borrar"
              onConfirm={removeTrack}
            />
          </>
        )}
      </main>
    </>
  );
}
