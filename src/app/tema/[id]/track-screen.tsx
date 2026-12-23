"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { CirclePlus, ArrowRight, Check, Download, Flag, ListPlus, Lock, MessageCircle, MoreHorizontal, Pencil, Share2, ShoppingBag, ShoppingCart, SlidersHorizontal, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { LikePad } from "@/components/mute/like-pad";
import { PracticePanel } from "@/components/practice/practice-panel";
import { ContactSheet } from "@/components/social/contact-sheet";
import { ReportDialog } from "@/components/social/report-dialog";
import { deleteTrack, getMyLike, getMyRating, getTrackStats, rateTrack, setLike } from "@/lib/actions";
import { SaveOfflineButton } from "@/components/tracks/save-offline-button";
import { ownMasterUrl, removeOwnFile } from "@/lib/storage";
import { emitLike, useLikeEvents } from "@/lib/like-events";
import { addToCart, getCartFormats, removeFromCart, type Format } from "@/lib/cart";
import { cn } from "@/lib/utils";
import { TopBar } from "@/components/layout/top-bar";
import { SectionHeader } from "@/components/mute/section-header";
import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { RealWaveform } from "@/components/player/real-waveform";
import { toPlayerTrack, usePlayer, usePlayerTime } from "@/components/player/player-provider";
import { Comments } from "@/components/tracks/comments";
import { useAddToPlaylist } from "@/components/playlists/playlist-picker";
import { MARKS_ROW, WaveMarkLines, WaveMarks } from "@/components/tracks/wave-marks";
import { Cover } from "@/components/tracks/cover";
import { FeedbackFaders } from "@/components/tracks/feedback-faders";
import { SimilarTracks } from "@/components/tracks/similar-tracks";
import { CreditsList } from "@/components/tracks/credits";
import { VersionsAB } from "@/components/tracks/versions-ab";
import { VideoClip } from "@/components/tracks/video-clip";
import { peekCover, SharedCover } from "@/components/tracks/shared-cover";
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
import { TrackScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { formatNumber, formatPrice, priceLabel, formatStars, formatTime, friendlyError, kindLabel, timeAgo } from "@/lib/format";
import { coverUsedElsewhere, getComments, getTrack } from "@/lib/queries";
import type { Comment } from "@/lib/types";
import { shareLink } from "@/lib/share";
import { useAsync } from "@/lib/use-async";

export function TrackScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: track, loading, error, reload, setData } = useAsync(() => getTrack(id), [id]);
  // Tapa ya vista en el feed: se dibuja apenas se entra, para que viaje a su lugar.
  const [peek] = useState(() => peekCover(id));
  const { requireAccount, session, isAdmin } = useAccountGate();
  const { current, isPlaying, playOrToggle, play, seek } = usePlayer();
  const comments = useAsync(() => getComments(id), [id]);
  const addToPlaylist = useAddToPlaylist();
  const [waveDuration, setWaveDuration] = useState(0);
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const { time, duration } = usePlayerTime();
  const [zoom, setZoom] = useState(false);
  const [view, setView] = useState<"escuchar" | "practicar">("escuchar");
  const editing = view === "practicar";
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
  const marked = (comments.data ?? []).filter((c) => c.at_seconds != null && !c.parent_id);
  const total = (isCurrent && duration) || waveDuration;

  /** Escuchar desde un segundo: si ya suena, salta; si no, arranca desde ahí. */
  const seekTo = useCallback(
    (t: number) => {
      if (!pt) return;
      if (isCurrent) seek(t);
      else play(pt, undefined, t);
    },
    [pt, isCurrent, seek, play],
  );

  /** Al tocar un puntito de la onda: salta a ese segundo y baja al comentario. */
  function pickMark(c: Comment) {
    if (c.at_seconds != null) seekTo(c.at_seconds);
    setHighlightId(c.id);
    document.getElementById(`c-${c.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    window.setTimeout(() => setHighlightId((h) => (h === c.id ? null : h)), 2200);
  }

  // Like dado desde la barra de reproducción o el feed: se refleja acá sin recargar.
  useLikeEvents("track", (e) => {
    if (e.trackId !== id) return;
    mine.setData((m) => ({ stars: m?.stars ?? null, liked: e.liked }));
    setData((t) => (t ? { ...t, likes_count: Math.max(0, t.likes_count + (e.liked ? 1 : -1)) } : t));
  });

  async function toggleLike() {
    if (!uid || !track) return;
    const next = !liked;
    mine.setData((m) => ({ stars: m?.stars ?? null, liked: next }));
    setData((t) => (t ? { ...t, likes_count: Math.max(0, t.likes_count + (next ? 1 : -1)) } : t));
    try {
      await setLike(track.id, uid, next);
      emitLike({ trackId: track.id, liked: next, source: "track" });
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
      toast.success(prev == null ? "Gracias por calificar" : "Calificación actualizada");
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
      if (track.cover_path && !(await coverUsedElsewhere(track.cover_path, track.id)))
        await removeOwnFile("covers", track.cover_path, uid, !isOwner && isAdmin);
      await removeOwnFile("masters", track.master_mp3_path, uid, !isOwner && isAdmin);
      await removeOwnFile("masters", track.master_wav_path, uid, !isOwner && isAdmin);
      toast.success("Tema borrado");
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
                <Button variant="ghost" size="icon" className="-mx-2 text-chip" aria-label="Más opciones">
                  <MoreHorizontal strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => shareLink(track.title, `/tema/${track.id}`)}>
                  <Share2 strokeWidth={1.5} /> Compartir
                </DropdownMenuItem>
                {!track.is_private && (
                  <DropdownMenuItem onClick={() => router.push(`/historia/nueva?tema=${track.id}`)}>
                    <CirclePlus strokeWidth={1.5} /> Subir a tu historia
                  </DropdownMenuItem>
                )}
                {isOwner && (
                  <DropdownMenuItem onClick={() => router.push(`/tema/${track.id}/editar`)}>
                    <Pencil strokeWidth={1.5} /> Editar datos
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

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-12 px-gutter pt-4 sm:gap-section lg:max-w-6xl lg:px-8 lg:pt-8">
        {loading ? (
          <TrackScreenSkeleton
            cover={
              peek !== undefined ? (
                <SharedCover trackId={id}>
                  <Cover id={id} title={peek.title} src={peek.coverUrl} alt="" className="w-full rounded-lg" />
                </SharedCover>
              ) : undefined
            }
          />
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
            {/* ---------- Portada + datos ----------
                Escuchar: en compu, portada fija a la izquierda y datos a la derecha.
                Editar tema: la portada se achica al lado del título (celu y compu) y el editor usa todo el ancho,
                así arranca más arriba en la pantalla. */}
            <section
              className={cn(
                editing
                  ? "grid grid-cols-[88px_minmax(0,1fr)] items-center gap-x-4 gap-y-7 sm:grid-cols-[120px_minmax(0,1fr)] sm:gap-x-6 lg:grid-cols-[160px_minmax(0,1fr)] lg:gap-x-8"
                  : "flex flex-col gap-7 lg:@feed:grid lg:@feed:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:@feed:items-start lg:@feed:gap-8 lg:@split:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:@split:gap-12",
              )}
            >
              <motion.button
                type="button"
                onClick={() => pt.coverUrl && setZoom(true)}
                // Si la tapa viene viajando desde el feed, no se agrega otra animación de entrada.
                initial={peek !== undefined ? false : { opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className={cn(
                  editing ? "w-full self-start" : "mx-auto w-[80%] max-w-[340px] lg:@feed:sticky lg:@feed:top-24 lg:@feed:mx-0 lg:@feed:w-full lg:@feed:max-w-none",
                )}
                aria-label={pt.coverUrl ? "Ver portada en pantalla completa" : "Sin portada"}
              >
                <SharedCover trackId={track.id}>
                  <Cover id={track.id} title={track.title} src={pt.coverUrl} alt={`Portada de ${track.title}`} className="w-full rounded-lg" />
                </SharedCover>
              </motion.button>

              {/* En "Editar tema" este bloque se "disuelve" (contents) y sus partes ocupan las dos columnas de la grilla. */}
              <div className={cn(editing ? "contents" : "flex min-w-0 flex-col gap-7")}>
                <div className={cn("flex min-w-0 flex-col", editing ? "gap-2 sm:gap-3" : "gap-3")}>
                  <h1 className={cn("font-heading break-words", editing ? "text-xl leading-tight sm:text-title" : "text-title")}>
                    {track.title}
                  </h1>
                  <Link href={`/u/${pt.username}`} className="group flex items-center gap-2.5 self-start">
                    <span className="flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-elevated text-xs font-semibold text-chip">
                      {track.profile?.avatar_url ? (
                        // eslint-disable-next-line @next/next/no-img-element -- fotos de Supabase Storage
                        <img src={track.profile.avatar_url} alt="" className="size-full object-cover" />
                      ) : (
                        (track.profile?.display_name || pt.username).charAt(0).toUpperCase()
                      )}
                    </span>
                    <span className="flex flex-col leading-tight">
                      <span className="text-sm font-semibold group-hover:underline">{track.profile?.display_name || pt.username}</span>
                      <span className="text-xs text-muted-foreground">
                        @{pt.username} · {timeAgo(track.created_at)}
                      </span>
                    </span>
                  </Link>
                  {track.is_private && (
                    <Tag className="gap-1 self-start text-foreground">
                      <Lock className="size-3" strokeWidth={1.5} /> Privado: solo vos
                    </Tag>
                  )}
                  {track.kind && track.kind !== "beat" && (
                    <Tag className="self-start">{kindLabel(track.kind)}</Tag>
                  )}
                  {/* Ficha de estudio: los datos del tema como la hoja de una sesión */}
                  {(() => {
                    const sheet = (
                      [
                        ["estilo", track.style],
                        ["mood", track.mood],
                        ["bpm", track.bpm ? String(track.bpm) : null],
                        ["tono", track.musical_key],
                        ["precio", track.price_ars != null ? priceLabel(track) : null],
                      ] as const
                    ).filter(([, v]) => v);
                    if (!sheet.length) return null;
                    return (
                      <dl
                        className="mt-2 grid gap-3"
                        style={{ gridTemplateColumns: `repeat(${sheet.length}, minmax(0, 1fr))` }}
                      >
                        {sheet.map(([k, v]) => (
                          <div key={k} className="flex min-w-0 flex-col gap-0.5 py-1">
                            <dt className="data text-xs text-muted-foreground">{k}</dt>
                            <dd className="data truncate text-sm">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    );
                  })()}
                </div>

                {/* ---------- Pestañas: escuchar el tema o editarlo (tono, tempo, letra, bucle, tomas) ---------- */}
                <div role="tablist" aria-label="Vistas del tema" className={cn("-mb-3 flex gap-6 border-b border-border", editing && "col-span-2")}>
                  {(
                    [
                      ["escuchar", "Escuchar"],
                      ["practicar", "Editar tema"],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      id={`tab-${id}`}
                      aria-selected={view === id}
                      aria-controls={`panel-${id}`}
                      onClick={() => setView(id)}
                      className={cn(
                        "-mb-px flex h-11 items-center gap-2 border-b-2 text-sm transition-colors",
                        view === id ? "border-primary font-semibold text-foreground" : "border-transparent text-muted-foreground hover:text-chip",
                      )}
                    >
                      {id === "practicar" && <SlidersHorizontal className="size-4" strokeWidth={1.5} />}
                      {label}
                    </button>
                  ))}
                </div>

                {/* ---------- Reproductor con onda real ---------- */}
                <div className={cn("flex flex-col gap-4", editing && "col-span-2 rounded-lg bg-card p-4 sm:p-5")}>
                  <div className="relative" style={{ paddingTop: marked.length ? MARKS_ROW + 6 : 0 }}>
                    <WaveMarks comments={marked} duration={total} isCurrent={isCurrent} onPick={pickMark} />
                    <div className="relative">
                      <RealWaveform track={pt} height={84} onDuration={setWaveDuration} />
                      <WaveMarkLines comments={marked} duration={total} />
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <PlayButton size="lg" playing={isCurrent && isPlaying} onClick={() => playOrToggle(pt)} />
                    <div className="data flex flex-1 justify-between text-xs text-muted-foreground">
                      <span className={isCurrent ? "text-chip" : undefined}>{isCurrent ? formatTime(time) : "00:00"}</span>
                      <span>{isCurrent && duration ? formatTime(duration) : waveDuration ? formatTime(waveDuration) : "—"}</span>
                    </div>
                    {marked.length > 0 && (
                      <span className="data hidden text-xs text-muted-foreground sm:inline">
                        {marked.length} {marked.length === 1 ? "marca" : "marcas"}
                      </span>
                    )}
                  </div>
                </div>

                {/* ---------- Formatos a la venta ---------- */}
                {track.price_ars != null && (
                  <div className="flex flex-col gap-2">
                    <span className="section-label text-muted-foreground">A la venta</span>
                    <div className="flex flex-col divide-y divide-border rounded-lg bg-card">
                      {([
                        ["mp3", track.price_mp3_ars],
                        ["wav", track.price_wav_ars],
                      ] as const)
                        .filter(([, p]) => p != null)
                        .map(([format, p]) => {
                          const inCart = inCartFormats.includes(format);
                          return (
                            <div key={format} className="flex items-center gap-3 px-4 py-3">
                              <span className="data flex h-8 w-11 shrink-0 items-center justify-center rounded-xs bg-elevated text-xs text-chip">
                                {format.toUpperCase()}
                              </span>
                              <span className="data flex-1 text-base font-semibold">{formatPrice(p!)}</span>
                              {isOwner ? (
                                <span className="text-xs text-muted-foreground">Tu beat</span>
                              ) : inCart ? (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  aria-label={`Sacar del carrito el ${format.toUpperCase()}`}
                                  className="bg-raised"
                                  onClick={() => void toggleCart(format)}
                                >
                                  <Check strokeWidth={2} /> En el carrito
                                </Button>
                              ) : (
                                <Button size="sm" onClick={() => requireAccount("comprar", () => void toggleCart(format))}>
                                  <ShoppingCart strokeWidth={1.75} /> Agregar al carrito
                                </Button>
                              )}
                            </div>
                          );
                        })}
                    </div>
                    {!isOwner && inCartFormats.length > 0 && (
                      <Button asChild variant="outline" className="w-full">
                        <Link href="/carrito">
                          Ir al carrito <ArrowRight strokeWidth={1.5} />
                        </Link>
                      </Button>
                    )}
                  </div>
                )}

                {view === "practicar" ? (
                  <div role="tabpanel" id="panel-practicar" aria-labelledby="tab-practicar" className="col-span-2">
                    <PracticePanel track={track} pt={pt} canDownload={track.allow_download || isOwner} />
                  </div>
                ) : (
                <div role="tabpanel" id="panel-escuchar" aria-labelledby="tab-escuchar" className="flex flex-col gap-7">
                {/* ---------- Acciones ---------- */}
                <div className="grid grid-cols-5 gap-1 [&>*]:h-16 [&>*]:flex-col [&>*]:justify-center [&>*]:gap-1.5 [&>*]:border-0 [&>*]:bg-transparent [&>*]:px-0 [&>*]:text-xs [&>*]:font-normal [&>*]:text-chip [&>*:hover]:bg-card [&_svg]:size-5!">
                  <LikePad liked={liked} count={track.likes_count} onPress={() => requireAccount("like", toggleLike)} quiet />
                  <Button variant="ghost" onClick={() => shareLink(track.title, `/tema/${track.id}`)}>
                    <Share2 strokeWidth={1.5} /> Compartir
                  </Button>
                  {isOwner ? (
                    <Button variant="ghost" onClick={() => router.push(`/tema/${track.id}/editar`)}>
                      <Pencil strokeWidth={1.5} /> Editar
                    </Button>
                  ) : (
                    <Button variant="ghost" onClick={() => requireAccount("contactar", () => setContactOpen(true))}>
                      <MessageCircle strokeWidth={1.5} /> Contactar
                    </Button>
                  )}
                  {track.price_ars != null ? (
                    isOwner ? (
                      <Button variant="ghost" onClick={() => void downloadMaster()}>
                        <Download strokeWidth={1.5} /> Tu archivo
                      </Button>
                    ) : (
                      <Button variant="ghost" asChild >
                        <Link href="/carrito">
                          <ShoppingBag strokeWidth={1.5} /> <span className="data">{inCartFormats.length ? "Carrito" : priceLabel(track)}</span>
                        </Link>
                      </Button>
                    )
                  ) : track.allow_download ? (
                    <Button variant="ghost" asChild>
                      <a
                        href={`${pt.audioUrl}?download=${encodeURIComponent(`${track.title}.mp3`)}`}
                        // Sin cuenta no se descarga: se pide la cuenta.
                        onClick={(e) => {
                          if (!requireAccount("descargar")) e.preventDefault();
                        }}
                      >
                        <Download strokeWidth={1.5} /> Descargar
                      </a>
                    </Button>
                  ) : (
                    <Button variant="ghost" disabled title="El productor no habilitó la descarga">
                      <Download strokeWidth={1.5} /> Sin descarga
                    </Button>
                  )}
                  <Button variant="ghost" onClick={() => addToPlaylist(pt)}>
                    <ListPlus strokeWidth={1.5} /> Playlist
                  </Button>
                </div>
                <SaveOfflineButton track={track} className="-mt-3" />

                {/* ---------- Calificación ---------- */}
                <div className="flex items-center justify-between gap-4 border-y border-border py-4">
                  <div className="flex flex-col gap-1.5">
                    <span className="section-label">Puntaje</span>
                    {track.ratings_count > 0 ? (
                      <span className="data text-lg font-medium">
                        {formatStars(track.avg_stars, track.ratings_count)}
                        <span className="text-xs text-muted-foreground">
                          {" "}
                          / 5 · {formatNumber(track.ratings_count)} {track.ratings_count === 1 ? "voto" : "votos"}
                        </span>
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">Sin votos todavía</span>
                    )}
                  </div>
                  {isOwner ? (
                    <span className="text-right text-xs text-muted-foreground">Tu tema: lo califican los demás</span>
                  ) : (
                    <div className="flex flex-col items-end gap-1">
                      <StarsInput value={myStars ?? 0} onSelect={(n) => requireAccount("calificar", () => void rate(n))} />
                      {myStars != null && <span className="data text-xs text-muted-foreground">Tu voto: {myStars}</span>}
                    </div>
                  )}
                </div>

                {/* ---------- Videoclip (YouTube, TikTok o Instagram) ---------- */}
                <VideoClip url={track.video_url} title={track.title} />

                {/* ---------- Versiones (A/B) y créditos ---------- */}
                <VersionsAB track={track} isOwner={isOwner} />
                <CreditsList credits={track.credits ?? []} />
                </div>
                )}
              </div>
            </section>

            {/* ---------- Comentarios (en compu, alineados con la columna de datos) ---------- */}
            <section
              id="comentarios"
              className={cn("flex scroll-mt-20 flex-col gap-5 sm:gap-8", editing ? "lg:max-w-3xl" : "lg:@feed:pl-[calc(240px+2rem)] lg:@split:pl-[calc(360px+3rem)]")}
            >
              <SectionHeader title="Comentarios" />
              <FeedbackFaders comments={comments.data ?? []} />
              <Comments
                trackId={track.id}
                list={comments}
                isCurrent={isCurrent}
                highlightId={highlightId}
                onSeek={(t) => {
                  seekTo(t);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            </section>

            {/* ---------- Temas parecidos ---------- */}
            <SimilarTracks track={track} />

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
