"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { motion } from "framer-motion";
import { Heart, Megaphone, MessageSquare, Reply, Star, UserPlus } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { markNotificationsRead } from "@/lib/actions";
import { timeAgo } from "@/lib/format";
import { getNotifications } from "@/lib/queries";
import type { Notification } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const ICON = {
  like: Heart,
  comment: MessageSquare,
  reply: Reply,
  follow: UserPlus,
  rating: Star,
  post_reply: Megaphone,
} as const;

function text(n: Notification) {
  const t = n.track?.title ? `“${n.track.title}”` : "tu tema";
  switch (n.type) {
    case "like":
      return `le dio like a ${t}`;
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
  }
}

function href(n: Notification) {
  if (n.type === "follow") return n.actor ? `/u/${n.actor.username}` : "#";
  if (n.type === "post_reply") return n.post_id ? `/tablon/${n.post_id}` : "/tablon";
  return n.track_id ? `/tema/${n.track_id}` : "#";
}

export default function NotificacionesPage() {
  const router = useRouter();
  const { ready, session } = useAccountGate();
  const uid = session?.user.id;
  const { data, loading, error, reload } = useAsync(() => (uid ? getNotifications(uid) : Promise.resolve([])), [uid]);

  useEffect(() => {
    if (ready && !session) router.replace("/entrar");
  }, [ready, session, router]);

  // Al abrir la pantalla, se marcan como leídas (el resaltado de esta vez se mantiene).
  useEffect(() => {
    if (uid && data?.some((n) => !n.read)) void markNotificationsRead(uid);
  }, [uid, data]);

  return (
    <>
      <TopBar back title="Notificaciones" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-gutter pt-6 pb-10">
        <h1 className="font-display-expanded text-title">
          Lo que <span className="text-primary">pasó</span>
        </h1>
        {loading || !ready ? (
          <div className="flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-16 bg-card" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState title="Todavía no tenés notificaciones.">
            Cuando alguien le dé like, comente, califique o te siga, aparece acá.
          </EmptyState>
        ) : (
          <ul className="flex flex-col">
            {data.map((n, i) => {
              const Icon = ICON[n.type];
              const name = n.actor?.display_name || n.actor?.username || "Alguien";
              return (
                <motion.li
                  key={n.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: Math.min(i, 8) * 0.03 }}
                >
                  <Link
                    href={href(n)}
                    className={cn(
                      "relative flex items-center gap-3 border-b border-border py-3.5 pr-2 pl-3 transition-colors hover:bg-card",
                      !n.read && "bg-card",
                    )}
                  >
                    {!n.read && <span className="absolute top-0 bottom-0 left-0 w-0.5 bg-primary" aria-hidden />}
                    <span className="relative">
                      <Avatar className="size-10 rounded-sm">
                        {n.actor?.avatar_url && <AvatarImage src={n.actor.avatar_url} alt="" className="rounded-sm object-cover" />}
                        <AvatarFallback className="rounded-sm bg-elevated text-xs">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <span className="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-xs border border-border bg-background">
                        <Icon className={cn("size-3", n.type === "like" || n.type === "rating" ? "text-primary" : "text-chip")} strokeWidth={2} />
                      </span>
                    </span>
                    <span className="min-w-0 flex-1 text-sm leading-snug">
                      <span className="font-semibold">@{n.actor?.username ?? "alguien"}</span>{" "}
                      <span className="text-chip">{text(n)}</span>
                    </span>
                    <span className="data shrink-0 text-[11px] text-muted-foreground">{timeAgo(n.created_at)}</span>
                    {!n.read && <span className="sr-only">(nueva)</span>}
                  </Link>
                </motion.li>
              );
            })}
          </ul>
        )}
      </main>
    </>
  );
}
