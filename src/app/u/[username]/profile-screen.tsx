"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Ban,
  Bell,
  CloudDownload,
  Flag,
  MessageSquareText,
  LogOut,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Share2,
  ShieldCheck,
  UserCheck,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { ContactSheet } from "@/components/social/contact-sheet";
import { ReportDialog } from "@/components/social/report-dialog";
import { getIsBlocked, getIsFollowing, setBlock, setFollow } from "@/lib/actions";
import { TopBar } from "@/components/layout/top-bar";
import { SectionHeader } from "@/components/mute/section-header";
import { Tag } from "@/components/mute/tag";
import { toPlayerTrack } from "@/components/player/player-provider";
import { EmptyState, ErrorState, TrackCardSkeleton } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { formatNumber, friendlyError } from "@/lib/format";
import { getProfileByUsername, getProfileStats, getTracksByUser } from "@/lib/queries";
import { shareLink } from "@/lib/share";
import { useAsync } from "@/lib/use-async";

const roleLabel = { productor: "Productor", artista: "Artista", ambos: "Productor y artista" } as const;

export function ProfileScreen() {
  const { username } = useParams<{ username: string }>();
  const router = useRouter();
  const { requireAccount, session, isAdmin, signOut } = useAccountGate();
  const [contactOpen, setContactOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);

  const profile = useAsync(() => getProfileByUsername(decodeURIComponent(username)), [username]);
  const userId = profile.data?.id;
  const stats = useAsync(() => (userId ? getProfileStats(userId) : Promise.resolve(null)), [userId]);
  const tracks = useAsync(() => (userId ? getTracksByUser(userId) : Promise.resolve([])), [userId]);
  const queue = useMemo(() => (tracks.data ?? []).map(toPlayerTrack), [tracks.data]);

  const uid = session?.user.id;
  const isMe = !!uid && uid === userId;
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

  return (
    <>
      <TopBar
        back
        title="Perfil"
        right={
          p ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="icon" aria-label="Más opciones">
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

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-section px-gutter pt-6">
        {profile.loading ? (
          <div className="flex flex-col gap-5">
            <Skeleton className="size-24 rounded-lg bg-card" />
            <Skeleton className="h-10 w-2/3 bg-card" />
            <Skeleton className="h-20 w-full bg-card" />
          </div>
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
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col gap-6"
            >
              <div className="flex items-end gap-5">
                <Avatar className="size-24 rounded-lg border border-border">
                  {p.avatar_url && <AvatarImage src={p.avatar_url} alt={`Foto de ${name}`} className="rounded-lg object-cover" />}
                  <AvatarFallback className="font-display-expanded rounded-lg bg-elevated text-2xl">
                    {name.slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                {p.role && <span className="section-label mb-1 text-primary">{roleLabel[p.role]}</span>}
              </div>

              <div className="flex flex-col gap-2">
                <h1 className="font-display-expanded text-title break-words">{name}</h1>
                <span className="data text-sm text-muted-foreground">@{p.username}</span>
              </div>

              {p.bio && <p className="max-w-xl text-lead text-muted-foreground">{p.bio}</p>}

              {p.styles && p.styles.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {p.styles.map((s) => (
                    <Tag key={s}>{s}</Tag>
                  ))}
                </div>
              )}

              <dl className="grid grid-cols-3 rounded-lg border border-border bg-card">
                {[
                  { label: "Temas", value: stats.data?.tracks },
                  { label: "Seguidores", value: stats.data?.followers },
                  { label: "Seguidos", value: stats.data?.following },
                ].map(({ label, value }, i) => (
                  <div key={label} className={`flex flex-col gap-1.5 px-4 py-3.5 ${i > 0 ? "border-l border-border" : ""}`}>
                    <dt className="section-label">{label}</dt>
                    <dd className="data text-lg font-medium">{value == null ? "—" : formatNumber(value)}</dd>
                  </div>
                ))}
              </dl>

              {isMe ? (
                <div className="flex flex-col gap-2">
                  <div className="grid grid-cols-2 gap-2">
                    <Button variant="outline" onClick={() => router.push("/perfil/completar")}>
                      <Pencil strokeWidth={1.5} /> Editar perfil
                    </Button>
                    <Button onClick={() => router.push("/subir")}>
                      <Plus strokeWidth={2} /> Subir tema
                    </Button>
                  </div>
                  <div className={isAdmin ? "grid grid-cols-2 gap-2" : "grid"}>
                    <Button variant="ghost" onClick={() => router.push("/guardados")}>
                      <CloudDownload strokeWidth={1.5} /> Guardados
                    </Button>
                    {isAdmin && (
                      <Button variant="ghost" onClick={() => router.push("/admin")}>
                        <ShieldCheck strokeWidth={1.5} /> Panel admin
                      </Button>
                    )}
                  </div>
                </div>
              ) : blocked ? (
                <p className="rounded-md border border-border px-4 py-3 text-sm text-muted-foreground">
                  Bloqueaste a esta persona.{" "}
                  <button type="button" className="font-medium text-foreground underline underline-offset-4" onClick={() => void toggleBlock()}>
                    Desbloquear
                  </button>
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    variant={following ? "outline" : "default"}
                    aria-pressed={following}
                    onClick={() => requireAccount("seguir", toggleFollow)}
                  >
                    {following ? <UserCheck strokeWidth={1.5} /> : <UserPlus strokeWidth={2} />}
                    {following ? "Siguiendo" : "Seguir"}
                  </Button>
                  <Button variant="outline" onClick={() => requireAccount("contactar", () => setContactOpen(true))}>
                    <MessageCircle strokeWidth={1.5} /> Contactar
                  </Button>
                </div>
              )}
            </motion.section>

            <section className="flex flex-col gap-8">
              <SectionHeader
                label={tracks.data ? `${tracks.data.length} ${tracks.data.length === 1 ? "tema" : "temas"}` : "Temas"}
                title={isMe ? "Tus temas" : "Sus temas"}
              />
              {tracks.loading ? (
                <div className="flex flex-col gap-3">
                  {[0, 1].map((i) => (
                    <TrackCardSkeleton key={i} />
                  ))}
                </div>
              ) : tracks.error ? (
                <ErrorState message={tracks.error} onRetry={tracks.reload} />
              ) : tracks.data && tracks.data.length > 0 ? (
                <div className="flex flex-col gap-3">
                  {tracks.data.map((t, i) => (
                    <TrackCard key={t.id} track={t} queue={queue} index={i} />
                  ))}
                </div>
              ) : (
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
              )}
            </section>

            <ContactSheet userId={p.id} open={contactOpen} onOpenChange={setContactOpen} />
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
