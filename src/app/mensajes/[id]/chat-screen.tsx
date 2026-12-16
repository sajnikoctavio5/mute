"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, ArrowUp, Music2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { PeerAvatar } from "@/components/chat/peer-avatar";
import { ShareTrackSheet } from "@/components/chat/share-track-sheet";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { refreshActivity, useActivityEvents } from "@/lib/activity";
import {
  chatMissing,
  deleteMessage,
  getConversation,
  getMessages,
  getTracksByIds,
  markConversationRead,
  sendMessage,
  type ChatPeer,
  type Message,
} from "@/lib/chat";
import { friendlyError } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const PAGE = 40;

function dayLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const start = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = (start(today) - start(d)) / 86400000;
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Ayer";
  if (diff < 7) return d.toLocaleDateString("es-AR", { weekday: "long" });
  return d.toLocaleDateString("es-AR", { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" });
}

function hour(iso: string) {
  return new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
}

/** Tarjeta de un tema compartido: portada, título, datos y play. */
function SharedTrack({ track, mine }: { track: Track | undefined; mine: boolean }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  if (!track) {
    return (
      <div className={cn("rounded-lg border border-border px-3 py-2.5 text-[13px] text-muted-foreground", mine ? "bg-elevated" : "bg-card")}>
        Este tema ya no está disponible.
      </div>
    );
  }
  const pt = toPlayerTrack(track);
  const playing = current?.id === track.id && isPlaying;
  return (
    <div className="flex w-72 max-w-[75vw] items-center gap-3 rounded-[10px] border border-border bg-card p-2 pr-3">
      <Link href={`/tema/${track.id}`} className="shrink-0">
        <Cover src={publicUrl("covers", track.cover_path)} alt={track.title} className="size-14 rounded-sm" iconSize="size-5" />
      </Link>
      <Link href={`/tema/${track.id}`} className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="truncate font-heading text-sm">{track.title}</span>
        <span className="truncate text-[12px] text-muted-foreground">@{track.profile?.username ?? "anónimo"}</span>
        <span className="data truncate text-[11px] text-muted-foreground">
          {[track.bpm ? `${track.bpm} bpm` : null, track.musical_key, track.style].filter(Boolean).join(" · ")}
        </span>
      </Link>
      <PlayButton size="sm" playing={playing} onClick={() => playOrToggle(pt, [pt])} />
    </div>
  );
}

export function ChatScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { ready, session } = useAccountGate();
  const { current } = usePlayer();
  const uid = session?.user.id;

  const [peer, setPeer] = useState<ChatPeer | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [tracks, setTracks] = useState<Record<string, Track>>({});
  const [state, setState] = useState<"loading" | "ready" | "missing" | "notfound" | { error: string }>("loading");
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    if (ready && !session) router.replace(`/entrar?next=/mensajes/${id}`);
  }, [ready, session, router, id]);

  const loadTracks = useCallback(async (list: Message[]) => {
    const ids = [...new Set(list.map((m) => m.track_id).filter(Boolean) as string[])];
    if (!ids.length) return;
    try {
      const found = await getTracksByIds(ids);
      setTracks((t) => ({ ...t, ...Object.fromEntries(found.map((x) => [x.id, x])) }));
    } catch {
      /* si falla, la tarjeta dice que no está disponible */
    }
  }, []);

  const markRead = useCallback(() => {
    void markConversationRead(id).then(() => refreshActivity());
  }, [id]);

  // Carga inicial.
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    (async () => {
      try {
        const conv = await getConversation(id, uid);
        if (!alive) return;
        if (!conv) return setState("notfound");
        setPeer(conv.peer);
        const list = await getMessages(id, undefined, PAGE);
        if (!alive) return;
        setMessages(list);
        setHasMore(list.length === PAGE);
        setState("ready");
        void loadTracks(list);
        if (list.some((m) => m.recipient_id === uid && !m.read_at)) markRead();
      } catch (err) {
        if (!alive) return;
        setState(chatMissing(err) ? "missing" : { error: friendlyError(err) });
      }
    })();
    return () => {
      alive = false;
    };
  }, [id, uid, loadTracks, markRead]);

  // Tiempo real: mensajes nuevos de esta conversación y "visto".
  useActivityEvents(
    (e) => {
      if (e.kind !== "message" || e.message.conversation_id !== id) return;
      const m = e.message;
      if (e.type === "UPDATE") {
        setMessages((list) => list.map((x) => (x.id === m.id ? { ...x, read_at: m.read_at } : x)));
        return;
      }
      setMessages((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
      if (m.track_id) void loadTracks([m]);
      if (m.recipient_id === uid && document.visibilityState === "visible") markRead();
    },
    [id, uid, loadTracks, markRead],
  );

  // Al volver a la pestaña, marca leído lo que llegó mientras tanto.
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "visible" && messages.some((m) => m.recipient_id === uid && !m.read_at)) markRead();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [messages, uid, markRead]);

  // Siempre abajo de todo cuando llega algo (salvo que estés leyendo los anteriores).
  useLayoutEffect(() => {
    if (stickToBottom.current) window.scrollTo(0, document.documentElement.scrollHeight);
  }, [messages, state, tracks]);

  useEffect(() => {
    const onScroll = () => {
      stickToBottom.current = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 160;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  async function loadOlder() {
    const first = messages.find((m) => !m.pending);
    if (!first) return;
    setLoadingMore(true);
    stickToBottom.current = false;
    const before = document.documentElement.scrollHeight;
    try {
      const older = await getMessages(id, first.created_at, PAGE);
      setMessages((list) => [...older, ...list]);
      setHasMore(older.length === PAGE);
      void loadTracks(older);
      requestAnimationFrame(() => window.scrollBy(0, document.documentElement.scrollHeight - before));
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setLoadingMore(false);
    }
  }

  async function send(body: string | null, track: Track | null = null) {
    if (!uid || (!body?.trim() && !track)) return;
    const tempId = `tmp-${Date.now()}`;
    const temp: Message = {
      id: tempId,
      conversation_id: id,
      sender_id: uid,
      recipient_id: "",
      body: body?.trim() || null,
      track_id: track?.id ?? null,
      created_at: new Date().toISOString(),
      read_at: null,
      pending: true,
    };
    if (track) setTracks((t) => ({ ...t, [track.id]: track }));
    stickToBottom.current = true;
    setMessages((list) => [...list, temp]);
    if (body) setText("");
    setSending(true);
    try {
      const saved = await sendMessage(id, uid, body, track?.id ?? null);
      // Si el tiempo real llegó antes, no se duplica.
      setMessages((list) => {
        const without = list.filter((m) => m.id !== tempId);
        return without.some((m) => m.id === saved.id) ? without : [...without, saved];
      });
    } catch (err) {
      setMessages((list) => list.filter((m) => m.id !== tempId));
      if (body) setText(body);
      toast.error(friendlyError(err));
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  async function unsend(m: Message) {
    setMessages((list) => list.filter((x) => x.id !== m.id));
    try {
      await deleteMessage(m.id);
    } catch (err) {
      setMessages((list) => [...list, m].sort((a, b) => a.created_at.localeCompare(b.created_at)));
      toast.error(friendlyError(err));
    }
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    // En compu, Enter manda y Shift+Enter baja de renglón. En el celu, el botón manda.
    if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
      e.preventDefault();
      void send(text);
    }
  }

  // Altura automática del campo de texto (hasta 5 renglones).
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [text]);

  const name = peer?.display_name || peer?.username || "Cuenta borrada";
  const lastMineIdx = messages.map((m) => m.sender_id === uid && !m.pending).lastIndexOf(true);
  const seen = lastMineIdx >= 0 && !!messages[lastMineIdx].read_at && messages.slice(lastMineIdx + 1).every((m) => m.sender_id === uid);
  const bottomOffset = current
    ? "calc(var(--nav-h) + var(--mini-player-h) + env(safe-area-inset-bottom))"
    : "calc(var(--nav-h) + env(safe-area-inset-bottom))";

  return (
    <>
      <header
        className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur-md"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex h-16 max-w-2xl items-center gap-3 px-gutter">
          <button
            type="button"
            aria-label="Volver"
            className="-ml-2 flex size-10 items-center justify-center rounded-md text-chip transition-colors hover:bg-card"
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/mensajes"))}
          >
            <ArrowLeft className="size-5" strokeWidth={1.5} />
          </button>
          {peer ? (
            <Link href={`/u/${peer.username}`} className="flex min-w-0 items-center gap-3">
              <PeerAvatar peer={peer} className="size-9" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-semibold">{name}</span>
                <span className="truncate text-[12px] text-muted-foreground">@{peer.username}</span>
              </span>
            </Link>
          ) : (
            <Skeleton className="h-9 w-40 bg-card" />
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col px-gutter pt-4" style={{ paddingBottom: "5.5rem" }}>
        {state === "loading" || !ready ? (
          <div className="flex flex-col gap-3">
            <Skeleton className="h-9 w-2/3 rounded-lg bg-card" />
            <Skeleton className="ml-auto h-9 w-1/2 rounded-lg bg-card" />
            <Skeleton className="h-9 w-3/5 rounded-lg bg-card" />
          </div>
        ) : state === "missing" ? (
          <EmptyState title="El chat se está por activar.">Falta un último paso en la base. En cuanto esté, vas a poder escribir acá.</EmptyState>
        ) : state === "notfound" ? (
          <EmptyState title="No encontramos esta conversación." action={<Link href="/mensajes" className="text-sm font-medium underline underline-offset-4">Ir a mensajes</Link>} />
        ) : typeof state === "object" ? (
          <ErrorState message={state.error} onRetry={() => router.refresh()} />
        ) : (
          <>
            {hasMore ? (
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => void loadOlder()}
                className="mx-auto mb-4 rounded-sm px-3 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-card hover:text-chip"
              >
                {loadingMore ? "Cargando…" : "Ver mensajes anteriores"}
              </button>
            ) : (
              peer && (
                // Arranque de la conversación, como en Instagram: la persona y un acceso a su perfil.
                <div className="mb-6 flex flex-col items-center gap-2 pt-4 text-center">
                  <PeerAvatar peer={peer} className="size-20" />
                  <span className="font-heading text-lg">{name}</span>
                  <span className="text-[13px] text-muted-foreground">@{peer.username} · MUTE</span>
                  <Link href={`/u/${peer.username}`} className="mt-1 rounded-md bg-elevated px-3 py-1.5 text-[13px] font-medium transition-colors hover:bg-wave">
                    Ver perfil
                  </Link>
                </div>
              )
            )}

            <ol className="flex flex-col">
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const next = messages[i + 1];
                const mine = m.sender_id === uid;
                const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
                const gap = prev && new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() > 15 * 60000;
                const sameAsPrev = prev && prev.sender_id === m.sender_id && !newDay && !gap;
                const lastOfRun = !next || next.sender_id !== m.sender_id || new Date(next.created_at).getTime() - new Date(m.created_at).getTime() > 15 * 60000;
                const bubble = m.body && (
                  <p
                    className={cn(
                      "max-w-[75vw] rounded-[10px] px-3 py-2 text-[15px] leading-snug break-words whitespace-pre-wrap sm:max-w-md",
                      mine ? "bg-chip text-background" : "bg-card text-foreground",
                      m.pending && "opacity-60",
                    )}
                  >
                    {m.body}
                  </p>
                );
                return (
                  <Fragment key={m.id}>
                    {(newDay || gap) && (
                      <li className="data py-3 text-center text-[11px] text-muted-foreground first-letter:uppercase">
                        {newDay ? `${dayLabel(m.created_at)} · ` : ""}
                        {hour(m.created_at)}
                      </li>
                    )}
                    <li className={cn("flex items-end gap-2", mine ? "justify-end" : "justify-start", sameAsPrev ? "mt-0.5" : "mt-2.5")}>
                      {!mine && (lastOfRun ? <PeerAvatar peer={peer} className="size-7" /> : <span className="w-7 shrink-0" />)}
                      <div className={cn("flex flex-col gap-1", mine ? "items-end" : "items-start")} title={hour(m.created_at)}>
                        {m.track_id && <SharedTrack track={tracks[m.track_id]} mine={mine} />}
                        {bubble &&
                          (mine && !m.pending ? (
                            <DropdownMenu>
                              <DropdownMenuTrigger className="text-left outline-none" aria-label="Opciones del mensaje">
                                {bubble}
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(m.body ?? "");
                                    toast("Copiado");
                                  }}
                                >
                                  Copiar
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => void unsend(m)}>Anular envío</DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          ) : (
                            bubble
                          ))}
                      </div>
                    </li>
                    {i === lastMineIdx && (seen || m.pending) && (
                      <li className="mt-1 text-right text-[11px] text-muted-foreground">{m.pending ? "Enviando…" : "Visto"}</li>
                    )}
                  </Fragment>
                );
              })}
            </ol>
          </>
        )}
      </main>

      {state === "ready" && (
        <div
          className="fixed inset-x-0 z-30 border-t border-border bg-background/95 backdrop-blur-md lg:left-sidebar"
          style={{ bottom: bottomOffset }}
        >
          <form
            className="mx-auto flex max-w-2xl items-end gap-2 px-gutter py-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              void send(text);
            }}
          >
            <button
              type="button"
              aria-label="Mandar un tema"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-card text-chip transition-colors hover:bg-elevated"
              onClick={() => setShareOpen(true)}
            >
              <Music2 className="size-[18px]" strokeWidth={1.5} />
            </button>
            <label className="flex min-h-10 flex-1 items-center rounded-[20px] border border-border bg-card px-4 py-2">
              <span className="sr-only">Mensaje</span>
              <textarea
                ref={inputRef}
                rows={1}
                value={text}
                maxLength={1000}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={onKey}
                placeholder="Mensaje…"
                className="max-h-[120px] w-full resize-none bg-transparent text-[15px] leading-snug outline-none placeholder:text-muted-foreground"
              />
            </label>
            <button
              type="submit"
              aria-label="Enviar"
              disabled={!text.trim() || sending}
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-white transition-[background-color,opacity] hover:bg-primary-press disabled:bg-elevated disabled:text-muted-foreground"
            >
              <ArrowUp className="size-[18px]" strokeWidth={2} />
            </button>
          </form>
        </div>
      )}

      <ShareTrackSheet open={shareOpen} onOpenChange={setShareOpen} onPick={(t) => void send(null, t)} />
    </>
  );
}
