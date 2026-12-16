"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { PenSquare, Search } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { NewChatSheet } from "@/components/chat/new-chat-sheet";
import { PeerAvatar } from "@/components/chat/peer-avatar";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useActivityEvents } from "@/lib/activity";
import { chatMissing, getConversations } from "@/lib/chat";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

function shortAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "ahora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} d`;
  return `${Math.floor(s / (86400 * 7))} sem`;
}

/** Bandeja de mensajes, como la de Instagram: foto, nombre, último mensaje y punto si hay sin leer. */
export default function MensajesPage() {
  const router = useRouter();
  const { ready, session } = useAccountGate();
  const uid = session?.user.id;
  const [missing, setMissing] = useState(false);
  const [filter, setFilter] = useState("");
  const [newOpen, setNewOpen] = useState(false);
  const { data, loading, error, reload } = useAsync(
    () =>
      uid
        ? getConversations(uid).catch((err) => {
            if (chatMissing(err)) {
              setMissing(true);
              return [];
            }
            throw err;
          })
        : Promise.resolve([]),
    [uid],
  );

  useEffect(() => {
    if (ready && !session) router.replace("/entrar?next=/mensajes");
  }, [ready, session, router]);

  // Llega un mensaje (o lo leyeron): se actualiza la bandeja.
  useActivityEvents((e) => e.kind === "message" && reload(), [reload]);

  const list = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return data ?? [];
    return (data ?? []).filter((c) => `${c.peer?.username} ${c.peer?.display_name ?? ""}`.toLowerCase().includes(q));
  }, [data, filter]);

  return (
    <>
      <TopBar
        back
        title="Mensajes"
        right={
          <button
            type="button"
            aria-label="Mensaje nuevo"
            className="-mx-2 flex size-10 items-center justify-center rounded-md text-chip transition-colors hover:bg-card"
            onClick={() => setNewOpen(true)}
          >
            <PenSquare className="size-5" strokeWidth={1.5} />
          </button>
        }
      />
      <main className="mx-auto flex w-full max-w-2xl flex-col pb-10">
        <div className="px-gutter pt-3 pb-2">
          <label className="flex h-10 items-center gap-2.5 rounded-md bg-card px-3 text-sm text-muted-foreground">
            <Search className="size-4" strokeWidth={1.5} />
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Buscar en tus chats"
              className="w-full bg-transparent text-foreground outline-none placeholder:text-muted-foreground"
            />
          </label>
        </div>

        {loading || !ready ? (
          <div className="flex flex-col gap-4 px-gutter pt-3">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3">
                <Skeleton className="size-14 rounded-full bg-card" />
                <div className="flex flex-1 flex-col gap-2">
                  <Skeleton className="h-3.5 w-1/3 bg-card" />
                  <Skeleton className="h-3 w-2/3 bg-card" />
                </div>
              </div>
            ))}
          </div>
        ) : missing ? (
          <div className="px-gutter pt-3">
            <EmptyState title="El chat se está por activar.">Falta un último paso en la base. En cuanto esté, tus mensajes aparecen acá.</EmptyState>
          </div>
        ) : error ? (
          <div className="px-gutter pt-3">
            <ErrorState message={error} onRetry={reload} />
          </div>
        ) : !data?.length ? (
          <div className="px-gutter pt-3">
            <EmptyState
              title="Todavía no tenés mensajes."
              action={
                <Button size="sm" onClick={() => setNewOpen(true)}>
                  Escribirle a alguien
                </Button>
              }
            >
              Escribile a un productor por su beat o a un cantante para una colaboración. También podés mandar temas.
            </EmptyState>
          </div>
        ) : (
          <>
            <span className="section-label px-gutter pt-3 pb-1">mensajes</span>
            <ul className="flex flex-col">
              {list.map((c) => {
                const mine = c.last_sender_id === uid;
                const name = c.peer?.display_name || c.peer?.username || "Cuenta borrada";
                return (
                  <li key={c.id}>
                    <Link href={`/mensajes/${c.id}`} className="flex items-center gap-3 px-gutter py-2.5 transition-colors hover:bg-card">
                      <PeerAvatar peer={c.peer} className="size-14" />
                      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className={cn("truncate text-sm", c.unread ? "font-semibold" : "font-medium")}>{name}</span>
                        <span className={cn("flex min-w-0 gap-1 text-[13px]", c.unread ? "font-semibold text-foreground" : "text-muted-foreground")}>
                          <span className="truncate">
                            {mine ? "Vos: " : ""}
                            {c.unread > 1 ? `${c.unread} mensajes nuevos` : c.last_message_preview}
                          </span>
                          <span aria-hidden>·</span>
                          <span className="data shrink-0 text-[11px] leading-5">{shortAgo(c.last_message_at)}</span>
                        </span>
                      </span>
                      {c.unread > 0 && (
                        <span className="size-2.5 shrink-0 rounded-full bg-primary" aria-label={`${c.unread} sin leer`} />
                      )}
                    </Link>
                  </li>
                );
              })}
              {!list.length && <li className="px-gutter py-6 text-sm text-muted-foreground">No hay chats con ese nombre.</li>}
            </ul>
          </>
        )}
      </main>
      <NewChatSheet open={newOpen} onOpenChange={setNewOpen} />
    </>
  );
}
