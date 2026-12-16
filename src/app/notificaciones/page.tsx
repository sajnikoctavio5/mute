"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { Cover } from "@/components/tracks/cover";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { markNotificationsRead, setFollow } from "@/lib/actions";
import { setActivity, useActivityEvents } from "@/lib/activity";
import { friendlyError } from "@/lib/format";
import { getNotifications } from "@/lib/queries";
import { publicUrl, supabase } from "@/lib/supabase";
import type { Notification } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const ROLE: Record<string, string> = {
  produccion: "producción",
  voz: "voz",
  mezcla: "mezcla",
  master: "master",
  letra: "letra",
};

/** Un renglón: una notificación, o varias juntas (los likes al mismo tema se agrupan, como en Instagram). */
type Row = { key: string; items: Notification[] };

function quoted(n: Notification) {
  return n.track?.title ? `“${n.track.title}”` : "tu tema";
}

function text(row: Row) {
  const n = row.items[0];
  const t = quoted(n);
  const many = row.items.length > 1;
  switch (n.type) {
    case "like":
      return many ? `le dieron like a ${t}` : `le dio like a ${t}`;
    case "comment":
      return `comentó ${t}`;
    case "reply":
      return `te respondió en ${t}`;
    case "follow":
      return "empezó a seguirte";
    case "rating":
      return `calificó ${t} con ${n.stars ?? "?"} ★`;
    case "post_reply":
      return "respondió tu posteo del tablón";
    case "sale":
      return n.track?.title ? `te compró ${t}` : "te compró un beat";
    case "credit":
      if (n.detail === "produccion") return `grabó sobre tu beat: ${t}`;
      return `te sumó a los créditos de ${t}${n.detail && ROLE[n.detail] ? ` (${ROLE[n.detail]})` : ""}`;
  }
}

function href(n: Notification) {
  if (n.type === "follow") return n.actor ? `/u/${n.actor.username}` : "#";
  if (n.type === "post_reply") return n.post_id ? `/tablon/${n.post_id}` : "/tablon";
  if (n.type === "sale") return "/vender";
  return n.track_id ? `/tema/${n.track_id}` : "#";
}

/** Hoy, Esta semana, Este mes y Antes (por días de calendario, como Instagram). */
function sectionOf(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days = (today.getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000;
  if (days <= 0) return "Hoy";
  if (days < 7) return "Esta semana";
  if (days < 30) return "Este mes";
  return "Antes";
}

function shortAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "ahora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`;
  return `${Math.floor(s / (86400 * 7))} sem`;
}

function group(list: Notification[]) {
  const sections: { title: string; rows: Row[] }[] = [];
  for (const n of list) {
    const title = sectionOf(n.created_at);
    let sec = sections.find((s) => s.title === title);
    if (!sec) sections.push((sec = { title, rows: [] }));
    const same = n.type === "like" && n.track_id ? sec.rows.find((r) => r.items[0].type === "like" && r.items[0].track_id === n.track_id) : null;
    if (same) same.items.push(n);
    else sec.rows.push({ key: n.id, items: [n] });
  }
  return sections;
}

function Face({ n, className }: { n: Notification; className?: string }) {
  const name = n.actor?.display_name || n.actor?.username || "?";
  return (
    <Avatar className={cn("size-11 rounded-full border border-border", className)}>
      {n.actor?.avatar_url && <AvatarImage src={n.actor.avatar_url} alt="" className="rounded-full object-cover" />}
      <AvatarFallback className="rounded-full bg-elevated text-xs">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}

export default function NotificacionesPage() {
  const router = useRouter();
  const { ready, session } = useAccountGate();
  const uid = session?.user.id;
  const { data, loading, error, reload } = useAsync(() => (uid ? getNotifications(uid) : Promise.resolve([])), [uid]);
  const actorIds = useMemo(() => [...new Set((data ?? []).filter((n) => n.type === "follow" && n.actor?.id).map((n) => n.actor!.id!))], [data]);
  const [following, setFollowing] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (ready && !session) router.replace("/entrar?next=/notificaciones");
  }, [ready, session, router]);

  // Al abrir la pantalla se marcan como leídas (el resaltado de esta vez se mantiene).
  useEffect(() => {
    if (uid && data?.some((n) => !n.read)) {
      setActivity({ notifications: 0 });
      void markNotificationsRead(uid);
    }
  }, [uid, data]);

  // A quiénes de los que te siguieron ya seguís (para el botón "Seguir también").
  useEffect(() => {
    if (!uid || !actorIds.length) return;
    void supabase
      .from("follows")
      .select("followee_id")
      .eq("follower_id", uid)
      .in("followee_id", actorIds)
      .then(({ data: rows }) => setFollowing(new Set((rows ?? []).map((r) => r.followee_id as string))));
  }, [uid, actorIds]);

  // Llega una nueva mientras mirás: aparece arriba.
  useActivityEvents((e) => e.kind === "notification" && reload(), [reload]);

  async function toggleFollow(id: string) {
    if (!uid) return;
    const next = !following.has(id);
    setFollowing((s) => {
      const c = new Set(s);
      if (next) c.add(id);
      else c.delete(id);
      return c;
    });
    try {
      await setFollow(id, uid, next);
    } catch (err) {
      toast.error(friendlyError(err));
      setFollowing((s) => {
        const c = new Set(s);
        if (next) c.delete(id);
        else c.add(id);
        return c;
      });
    }
  }

  const sections = useMemo(() => group(data ?? []), [data]);

  return (
    <>
      <TopBar back title="Notificaciones" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-2xl flex-col pt-2 pb-10">
        {loading || !ready ? (
          <div className="flex flex-col gap-4 px-gutter pt-4">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-11 rounded-full bg-card" />
                <Skeleton className="h-4 flex-1 bg-card" />
                <Skeleton className="size-11 bg-card" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="px-gutter pt-4">
            <ErrorState message={error} onRetry={reload} />
          </div>
        ) : !data?.length ? (
          <div className="px-gutter pt-4">
            <EmptyState title="Todavía no tenés notificaciones.">
              Cuando alguien le dé like a tus temas, comente, te siga, grabe sobre tu beat o te compre uno, aparece acá.
            </EmptyState>
          </div>
        ) : (
          sections.map((sec) => (
            <section key={sec.title} className="border-b border-border pb-2 last:border-b-0">
              <h2 className="px-gutter pt-5 pb-2 font-heading text-base">{sec.title.toLowerCase()}</h2>
              <ul className="flex flex-col">
                {sec.rows.map((row, i) => {
                  const n = row.items[0];
                  const unread = row.items.some((x) => !x.read);
                  const others = row.items.length - 1;
                  const cover = n.track ? publicUrl("covers", n.track.cover_path) : null;
                  const actorId = n.actor?.id;
                  return (
                    <motion.li
                      key={row.key}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(i, 8) * 0.025 }}
                      className={cn("relative flex items-center gap-3 px-gutter py-2.5", unread && "bg-card/60")}
                    >
                      <Link href={n.actor ? `/u/${n.actor.username}` : "#"} className="relative shrink-0" aria-label={n.actor ? `@${n.actor.username}` : undefined}>
                        {others > 0 && row.items[1] ? (
                          // Dos caras encimadas cuando son varias personas.
                          <span className="relative block size-11">
                            <Face n={row.items[1]} className="absolute top-0 right-0 size-8" />
                            <Face n={n} className="absolute bottom-0 left-0 size-8 ring-2 ring-background" />
                          </span>
                        ) : (
                          <Face n={n} />
                        )}
                      </Link>
                      <Link href={href(n)} className="min-w-0 flex-1 text-sm leading-snug">
                        <span className="font-semibold">{n.actor?.username ?? "alguien"}</span>
                        {others > 0 && (
                          <>
                            {others === 1 ? " y " : ", "}
                            {others === 1 ? (
                              <span className="font-semibold">{row.items[1].actor?.username ?? "alguien"}</span>
                            ) : (
                              <span>
                                <span className="font-semibold">{row.items[1].actor?.username ?? "alguien"}</span> y {others - 1} más
                              </span>
                            )}
                          </>
                        )}{" "}
                        <span className="text-chip">{text(row)}</span>{" "}
                        <span className="data text-[11px] whitespace-nowrap text-muted-foreground">{shortAgo(n.created_at)}</span>
                        {unread && <span className="sr-only">(nueva)</span>}
                      </Link>
                      {n.type === "follow" && actorId ? (
                        <Button
                          size="sm"
                          variant={following.has(actorId) ? "ghost" : "default"}
                          className={cn("h-8 shrink-0 px-3", following.has(actorId) && "bg-elevated hover:bg-wave")}
                          onClick={() => void toggleFollow(actorId)}
                        >
                          {following.has(actorId) ? "Siguiendo" : "Seguir"}
                        </Button>
                      ) : n.track ? (
                        <Link href={href(n)} className="shrink-0" tabIndex={-1} aria-hidden>
                          <Cover src={cover} alt="" className="size-11 rounded-sm" iconSize="size-4" />
                        </Link>
                      ) : null}
                    </motion.li>
                  );
                })}
              </ul>
            </section>
          ))
        )}
      </main>
    </>
  );
}
