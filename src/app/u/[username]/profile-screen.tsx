"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowUpRight, Ban, Bell, ChartColumn, CloudDownload, Flag, Smartphone, Grid3x3, Headphones, List, ListMusic, Lock, LogOut, MessageSquareText, MoreHorizontal, Package, Pencil, Plus, Share2, ShieldCheck, ShoppingCart, UserCheck, UserPlus, Wallet } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { useOpenChat } from "@/components/chat/use-open-chat";
import { ContactSheet } from "@/components/social/contact-sheet";
import { HighlightsRow } from "@/components/stories/highlights-row";
import { StoryRing } from "@/components/stories/story-ring";
import { firstUnseen, StoryViewer } from "@/components/stories/story-viewer";
import { ReportDialog } from "@/components/social/report-dialog";
import { getIsBlocked, getIsFollowing, setBlock, setFollow } from "@/lib/actions";
import { InstallAppSheet, useInstallApp } from "@/components/layout/install-app";
import { TopBar } from "@/components/layout/top-bar";
import { Tag } from "@/components/mute/tag";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer, type PlayerTrack } from "@/components/player/player-provider";
import { PreviewBadge, useHoverPreview } from "@/components/player/hover-preview";
import { Cover } from "@/components/tracks/cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ProfileScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, friendlyError } from "@/lib/format";
import { getProfileByUsername, getProfileStats, getTracksByUser } from "@/lib/queries";
import { shareLink } from "@/lib/share";
import { getHighlights, getSeen, getStoriesByUser, isLive, type StoryGroup } from "@/lib/stories";
import { playStory } from "@/lib/story-audio";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/** Botones grises tipo Instagram (más suaves que el borde fino). */
const soft = "bg-elevated font-semibold text-foreground hover:bg-wave hover:text-foreground";

const roleLabel = { productor: "Productor", artista: "Artista", ambos: "Productor y artista" } as const;

export function ProfileScreen() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const { requireAccount, session, isAdmin, signOut } = useAccountGate();
  const [contactOpen, setContactOpen] = useState(false);
  const chat = useOpenChat();
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const app = useInstallApp();
  const [view, setView] = useState<"grid" | "list">("grid");
  const { current, isPlaying } = usePlayer();

  const profile = useAsync(() => getProfileByUsername(decodeURIComponent(username)), [username]);
  const userId = profile.data?.id;
  const stats = useAsync(() => (userId ? getProfileStats(userId) : Promise.resolve(null)), [userId]);
  const tracks = useAsync(() => (userId ? getTracksByUser(userId) : Promise.resolve([])), [userId]);
  const queue = useMemo(() => (tracks.data ?? []).map(toPlayerTrack), [tracks.data]);

  const uid = session?.user.id;
  const isMe = !!uid && uid === userId;
  // Historias vigentes (anillo en la foto) y destacadas. Null si la base todavía no las tiene.
  const stories = useAsync(async () => {
    const list = userId ? await getStoriesByUser(userId) : null;
    if (!userId || !list) return null;
    const [highlights, seen] = await Promise.all([getHighlights(userId, list), getSeen(uid, list.map((s) => s.id))]);
    return { list, highlights, seen };
  }, [userId, uid]);
  const live = (stories.data?.list ?? []).filter(isLive);
  const seenStories = stories.data?.seen;
  const [storyOpen, setStoryOpen] = useState<StoryGroup | null>(null);
  const rel = useAsync(
    async () =>
      uid && userId && uid !== userId
        ? { following: await getIsFollowing(userId, uid), blocked: await getIsBlocked(userId, uid) }
        : { following: false, blocked: false },
    [uid, userId],
  );
  const following = rel.data?.following ?? false;
  const blocked = rel.data?.blocked ?? false;

  const p = profile.data;
  const name = p?.display_name || p?.username || "";
  // Links públicos del perfil. WhatsApp no va acá: se ve solo con "Contactar" (pide cuenta).
  const links = [
    p?.instagram && { label: "Instagram", href: `https://instagram.com/${encodeURIComponent(p.instagram)}` },
    p?.spotify && { label: "Spotify", href: /^https?:\/\//.test(p.spotify) ? p.spotify : `https://${p.spotify}` },
  ].filter(Boolean) as { label: string; href: string }[];
  // Anillo naranja en la foto mientras suena un tema de esta persona (como una historia en vivo).
  const playingTheirs = isPlaying && !!current && (tracks.data ?? []).some((t) => t.id === current.id);

  function openStories() {
    if (!p || !live.length) return;
    const group = { key: p.id, userId: p.id, author: p, stories: live };
    void playStory(live[firstUnseen(group, seenStories)]).catch(() => undefined);
    setStoryOpen(group);
  }

  async function toggleFollow() {
    if (!uid || !userId) return;
    const next = !following;
    rel.setData((r) => ({ blocked: r?.blocked ?? false, following: next }));
    stats.setData((s) => (s ? { ...s, followers: Math.max(0, s.followers + (next ? 1 : -1)) } : s));
    try {
      await setFollow(userId, uid, next);
    } catch (err) {
      rel.setData((r) => ({ blocked: r?.blocked ?? false, following: !next }));
      stats.setData((s) => (s ? { ...s, followers: Math.max(0, s.followers + (next ? -1 : 1)) } : s));
      toast.error(friendlyError(err));
    }
  }

  async function toggleBlock() {
    if (!uid || !userId) return;
    try {
      await setBlock(userId, uid, !blocked);
      rel.setData((r) => ({ following: r?.following ?? false, blocked: !blocked }));
      toast.success(blocked ? `Desbloqueaste a @${p?.username}.` : `Bloqueaste a @${p?.username}. Ya no puede comentar tus temas ni responder tus posteos.`);
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  const photo = p && (
    <Avatar className="size-[84px] border-[3px] border-background sm:size-28">
      {p.avatar_url && <AvatarImage src={p.avatar_url} alt={`Foto de ${name}`} className="object-cover" />}
      <AvatarFallback className="font-heading bg-elevated text-2xl">{name.slice(0, 2)}</AvatarFallback>
    </Avatar>
  );

  return (
    <>
      <TopBar
        back
        title={p ? `@${p.username}` : "Perfil"}
        right={
          p ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="-mx-2 text-chip" aria-label="Más opciones">
                  <MoreHorizontal strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={() => shareLink(`@${p.username} en MUTE`, `/u/${p.username}`)}>
                  <Share2 strokeWidth={1.5} /> Compartir perfil
                </DropdownMenuItem>
                {isMe ? (
                  <>
                    <DropdownMenuItem onClick={() => router.push("/perfil/completar")}>
                      <Pencil strokeWidth={1.5} /> Editar perfil
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/notificaciones")}>
                      <Bell strokeWidth={1.5} /> Notificaciones
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => router.push("/guardados")}>
                      <CloudDownload strokeWidth={1.5} /> Guardados
                    </DropdownMenuItem>
                    {!app.standalone && (
                      <DropdownMenuItem onClick={() => setInstallOpen(true)}>
                        <Smartphone strokeWidth={1.5} /> Instalar app
                      </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => router.push("/beta")}>
                      <MessageSquareText strokeWidth={1.5} /> Mandar feedback
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={async () => {
                        await signOut();
                        router.replace("/");
                      }}
                    >
                      <LogOut strokeWidth={1.5} /> Salir
                    </DropdownMenuItem>
                  </>
                ) : (
                  <>
                    <DropdownMenuItem onClick={() => requireAccount("denunciar", () => setReportOpen(true))}>
                      <Flag strokeWidth={1.5} /> Denunciar
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant={blocked ? "default" : "destructive"}
                      onClick={() => requireAccount("denunciar", () => (blocked ? void toggleBlock() : setBlockOpen(true)))}
                    >
                      <Ban strokeWidth={1.5} /> {blocked ? "Desbloquear" : "Bloquear"}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="size-10" />
          )
        }
      />

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-gutter pt-4 lg:max-w-[935px] lg:pt-8">
        {profile.loading ? (
          <ProfileScreenSkeleton />
        ) : profile.error ? (
          <ErrorState message={profile.error} onRetry={profile.reload} />
        ) : !p ? (
          <EmptyState
            title={`No encontramos a @${decodeURIComponent(username)}.`}
            action={
              <Button variant="outline" asChild>
                <Link href="/buscar">Buscar personas</Link>
              </Button>
            }
          />
        ) : (
          <>
            <motion.section
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-4"
            >
              {/* Foto + números, como en Instagram */}
              <div className="flex items-center gap-6 sm:gap-10">
                {live.length > 0 ? (
                  <button type="button" onClick={openStories} aria-label={`Ver la historia de @${p.username}`} className="shrink-0 rounded-full">
                    <StoryRing seen={live.map((s) => !isMe && !!seenStories?.has(s.id))} className="p-1.5">
                      {photo}
                    </StoryRing>
                  </button>
                ) : (
                  <div
                    className={cn(
                      "shrink-0 rounded-full p-[3px] transition-colors duration-300",
                      playingTheirs ? "bg-primary" : "bg-border",
                    )}
                  >
                    {photo}
                  </div>
                )}

                <dl className="grid flex-1 grid-cols-3 text-center sm:max-w-md">
                  {[
                    { label: stats.data?.tracks === 1 ? "tema" : "temas", value: stats.data?.tracks },
                    { label: stats.data?.followers === 1 ? "seguidor" : "seguidores", value: stats.data?.followers },
                    { label: stats.data?.following === 1 ? "seguido" : "seguidos", value: stats.data?.following },
                  ].map(({ label, value }) => (
                    <div key={label} className="flex flex-col items-center gap-0.5">
                      <dd className="data order-1 text-lg leading-tight font-semibold sm:text-xl">
                        {value == null ? "—" : formatNumber(value)}
                      </dd>
                      <dt className="order-2 text-sm text-muted-foreground">{label}</dt>
                    </div>
                  ))}
                </dl>
              </div>

              {/* Nombre, rol, bio y estilos */}
              <div className="flex flex-col gap-1.5">
                <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                  <h1 className="font-heading text-xl leading-tight break-words">{name}</h1>
                  {p.role && <span className="section-label">{roleLabel[p.role]}</span>}
                </div>
                {/* En lugar de la bio: los links que la persona cargó (solo la palabra) */}
                {links.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                    {links.map(({ label, href }) => (
                      <a
                        key={label}
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sm font-semibold text-chip underline-offset-4 transition-colors hover:text-primary hover:underline"
                      >
                        {label}
                        <ArrowUpRight className="size-3.5" strokeWidth={1.5} />
                      </a>
                    ))}
                  </div>
                )}
                {p.styles && p.styles.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {p.styles.map((s) => (
                      <Tag key={s}>{s}</Tag>
                    ))}
                  </div>
                )}
              </div>

              {/* Botones */}
              {isMe ? (
                <div className="flex gap-2 sm:max-w-lg">
                  <Button variant="ghost" size="sm" className={cn("flex-1", soft)} onClick={() => router.push("/perfil/completar")}>
                    Editar perfil
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn("flex-1", soft)}
                    onClick={() => shareLink(`@${p.username} en MUTE`, `/u/${p.username}`)}
                  >
                    Compartir perfil
                  </Button>
                  <Button size="sm" className="px-3" aria-label="Subir tema" onClick={() => router.push("/subir")}>
                    <Plus strokeWidth={2} />
                  </Button>
                </div>
              ) : blocked ? (
                <p className="rounded-md bg-card px-4 py-3 text-sm text-muted-foreground">
                  Bloqueaste a esta persona.{" "}
                  <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => void toggleBlock()}>
                    Desbloquear
                  </button>
                </p>
              ) : (
                <div className="flex gap-2 sm:max-w-lg">
                  <Button
                    size="sm"
                    variant={following ? "ghost" : "default"}
                    className={cn("flex-1", following && soft)}
                    aria-pressed={following}
                    onClick={() => requireAccount("seguir", toggleFollow)}
                  >
                    {following ? <UserCheck strokeWidth={1.5} /> : <UserPlus strokeWidth={2} />}
                    {following ? "Siguiendo" : "Seguir"}
                  </Button>
                  <Button variant="ghost" size="sm" className={cn("flex-1", soft)} disabled={chat.opening} onClick={() => chat.open(p.id)}>
                    Mensaje
                  </Button>
                  <Button variant="ghost" size="sm" className={cn("flex-1", soft)} onClick={() => requireAccount("contactar", () => setContactOpen(true))}>
                    Contactar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className={cn("px-3", soft)}
                    aria-label="Compartir perfil"
                    onClick={() => shareLink(`@${p.username} en MUTE`, `/u/${p.username}`)}
                  >
                    <Share2 strokeWidth={1.5} />
                  </Button>
                </div>
              )}

              {/* Historias destacadas: las que quedan para siempre */}
              {stories.data && (
                <HighlightsRow
                  userId={p.id}
                  author={p}
                  isMe={isMe}
                  stories={stories.data.list}
                  highlights={stories.data.highlights}
                  onChanged={stories.reload}
                />
              )}

              {/* Accesos propios: en fila y sin círculos, para que no se confundan con las destacadas */}
              {isMe && (
                <div className="-mx-gutter flex gap-2 overflow-x-auto px-gutter pt-1 pb-1 scrollbar-none">
                  {[
                    { label: "Estadísticas", icon: ChartColumn, href: "/estadisticas" },
                    { label: "Compras", icon: Package, href: "/compras" },
                    { label: "Subir", icon: Plus, href: "/subir" },
                    { label: "Playlists", icon: ListMusic, href: "/playlists" },
                    { label: "Carrito", icon: ShoppingCart, href: "/carrito" },
                    { label: "Cobros", icon: Wallet, href: "/vender" },
                    { label: "Guardados", icon: CloudDownload, href: "/guardados" },
                    { label: "Avisos", icon: Bell, href: "/notificaciones" },
                    { label: "Feedback", icon: MessageSquareText, href: "/beta" },
                    ...(isAdmin ? [{ label: "Admin", icon: ShieldCheck, href: "/admin" }] : []),
                  ].map(({ label, icon: Icon, href }) => (
                    <Link key={href} href={href} className="flex h-10 shrink-0 items-center gap-2 rounded-md bg-card px-3 text-sm text-chip transition-colors hover:bg-elevated">
                      <Icon className="size-4" strokeWidth={1.5} />
                      {label}
                    </Link>
                  ))}
                </div>
              )}
            </motion.section>

            {/* ---------- Temas: grilla tipo Instagram o lista ---------- */}
            <section className="-mx-gutter flex flex-col sm:mx-0">
              <div className="flex border-t border-border" role="tablist" aria-label="Cómo ver los temas">
                {(
                  [
                    { id: "grid", label: "Grilla", icon: Grid3x3 },
                    { id: "list", label: "Lista", icon: List },
                  ] as const
                ).map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={view === id}
                    aria-label={label}
                    onClick={() => setView(id)}
                    className={cn(
                      "-mt-px flex h-12 flex-1 items-center justify-center gap-2 border-t transition-colors",
                      view === id ? "border-foreground text-foreground" : "border-transparent text-muted-foreground hover:text-chip",
                    )}
                  >
                    <Icon className="size-[18px]" strokeWidth={1.5} />
                    <span className="section-label hidden text-inherit sm:inline">{label}</span>
                  </button>
                ))}
              </div>

              {tracks.loading ? (
                <div className="grid grid-cols-3 gap-[2px] sm:gap-1">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <Skeleton key={i} className="aspect-square rounded-none bg-card" />
                  ))}
                </div>
              ) : tracks.error ? (
                <div className="px-gutter sm:px-0">
                  <ErrorState message={tracks.error} onRetry={tracks.reload} />
                </div>
              ) : tracks.data && tracks.data.length > 0 ? (
                view === "grid" ? (
                  <div className="grid grid-cols-3 gap-[2px] sm:gap-1">
                    {tracks.data.map((t, i) => (
                      <GridTile key={t.id} track={t} index={i} queue={queue} />
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-col gap-3 px-gutter pt-2 sm:px-0">
                    {tracks.data.map((t, i) => (
                      <TrackCard key={t.id} track={t} queue={queue} index={i} />
                    ))}
                  </div>
                )
              ) : (
                <div className="px-gutter pt-4 sm:px-0">
                  <EmptyState
                    title={isMe ? "Todavía no subiste temas." : `@${p.username} todavía no subió temas.`}
                    action={
                      isMe ? (
                        <Button onClick={() => router.push("/subir")}>
                          <Plus strokeWidth={2} /> Subí tu primer beat
                        </Button>
                      ) : undefined
                    }
                  />
                </div>
              )}
            </section>

            {storyOpen && (
              <StoryViewer
                groups={[storyOpen]}
                seen={seenStories}
                onSeen={(id) => stories.setData((d) => (d ? { ...d, seen: new Set(d.seen).add(id) } : d))}
                onDeleted={stories.reload}
                onHighlighted={stories.reload}
                onClose={() => setStoryOpen(null)}
              />
            )}
            <ContactSheet userId={p.id} open={contactOpen} onOpenChange={setContactOpen} />
            <InstallAppSheet open={installOpen} onOpenChange={setInstallOpen} />
            <ReportDialog target={{ type: "profile", id: p.id }} open={reportOpen} onOpenChange={setReportOpen} />
            <ConfirmDialog
              open={blockOpen}
              onOpenChange={setBlockOpen}
              destructive
              title={`¿Bloquear a @${p.username}?`}
              description="No va a poder comentar tus temas ni responder tus posteos. No le avisamos."
              confirmLabel="Bloquear"
              onConfirm={toggleBlock}
            />
          </>
        )}
      </main>
    </>
  );
}

/** Cuadro de la grilla: portada (o "tapa" con el título si no tiene), plays abajo a la izquierda y un play chiquito abajo a la derecha. */
function GridTile({ track, index, queue }: { track: Track; index: number; queue: PlayerTrack[] }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const pt = toPlayerTrack(track);
  const preview = useHoverPreview(pt);
  const isCurrent = current?.id === track.id;
  const playing = isCurrent && isPlaying;
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3, delay: Math.min(index, 9) * 0.03 }}
      className="group relative aspect-square overflow-hidden bg-elevated"
    >
      <Link
        href={`/tema/${track.id}`}
        className="block size-full"
        aria-label={track.title}
        onPointerEnter={preview.onPointerEnter}
        onPointerLeave={preview.onPointerLeave}
      >
        <Cover showTitle id={track.id} title={track.title} src={pt.coverUrl} alt="" className="size-full rounded-none border-0 transition-opacity duration-150 group-hover:opacity-90" />
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
        <span className="data pointer-events-none absolute bottom-2 left-2 flex items-center gap-1 text-xs text-white">
          {isCurrent ? <Equalizer playing={isPlaying} /> : <Headphones className="size-3" strokeWidth={1.5} />}
          {formatNumber(track.plays)}
        </span>
        {isCurrent && <span className="pointer-events-none absolute inset-0 border-2 border-primary" aria-hidden />}
        {track.is_private && (
          <span className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1 rounded-xs bg-black/70 px-1.5 py-0.5 text-xs text-white">
            <Lock className="size-2.5" strokeWidth={2} /> Privado
          </span>
        )}
        <PreviewBadge active={preview.active} />
      </Link>
      {/* Se escucha sin entrar al tema */}
      <PlayButton
        size="sm"
        className={cn("absolute right-1.5 bottom-1.5 size-7 sm:right-2 sm:bottom-2 sm:size-9 [&_svg]:size-3 sm:[&_svg]:size-3.5", !isCurrent && "bg-black/60 hover:bg-primary group-hover:bg-primary")}
        playing={playing}
        label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
        onClick={() => playOrToggle(pt, queue)}
      />
    </motion.div>
  );
}
