"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { Bookmark, ChevronLeft, ChevronRight, Eye, Flag, Loader2, MessageCircle, Play, Trash2, X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { PeerAvatar } from "@/components/chat/peer-avatar";
import { useOpenChat } from "@/components/chat/use-open-chat";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { toPlayerTrack, usePlayer } from "@/components/player/player-provider";
import { ReportDialog } from "@/components/social/report-dialog";
import { AddToHighlightSheet } from "@/components/stories/highlight-sheets";
import { Cover } from "@/components/tracks/cover";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { friendlyError, timeAgo } from "@/lib/format";
import { deleteStory, getViewers, isLive, markSeen, storyCoverUrl, storyTitle, type Story, type StoryGroup } from "@/lib/stories";
import { playStory, restartStory, stopStory, storyAudio, storyElapsed } from "@/lib/story-audio";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/** Por dónde arranca un grupo: lo primero que no escuchaste (o desde el principio). */
export function firstUnseen(g: StoryGroup, seen: Set<string> | undefined) {
  return Math.max(0, g.stories.findIndex((s) => !seen?.has(s.id)));
}

type Props = {
  groups: StoryGroup[];
  startGroup?: number;
  seen?: Set<string>;
  onSeen?: (id: string) => void;
  onDeleted?: (id: string) => void;
  /** Cambió qué historias están en destacadas (para refrescar el perfil). */
  onHighlighted?: () => void;
  onClose: () => void;
};

type Sheet = "viewers" | "report" | "delete" | "highlight" | null;

const HOLD_MS = 200;

/**
 * Visor de historias a pantalla completa: avanza solo, tocar a la derecha pasa y a la izquierda vuelve,
 * mantener apretado pausa, deslizar al costado cambia de persona y deslizar para abajo cierra.
 */
export function StoryViewer({ groups: initial, startGroup = 0, seen, onSeen, onDeleted, onHighlighted, onClose }: Props) {
  const router = useRouter();
  const { me, requireAccount } = useAccountGate();
  const player = usePlayer();
  const chat = useOpenChat();
  // Copia propia: el orden no cambia mientras se mira, aunque atrás se marquen como vistas.
  const [groups, setGroups] = useState(initial);
  const [pos, setPos] = useState(() => ({ g: startGroup, s: firstUnseen(initial[startGroup], seen) }));
  const [sheet, setSheet] = useState<Sheet>(null);
  const [holding, setHolding] = useState(false);
  const [paused, setPaused] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);

  const group = groups[pos.g];
  const story = group.stories[pos.s];
  const mine = !!me && me.id === story.user_id;
  const stopped = paused || holding || sheet !== null;

  const content = useRef<HTMLDivElement>(null);
  const bar = useRef<HTMLSpanElement>(null);
  const wave = useRef<HTMLDivElement>(null);

  const close = useCallback(() => {
    stopStory();
    onClose();
  }, [onClose]);

  const go = useCallback(
    (step: 1 | -1, wholeGroup = false) => {
      setWaiting(true);
      setFailed(false);
      setPaused(false);
      const s = pos.s + step;
      if (!wholeGroup && s >= 0 && s < group.stories.length) return setPos({ g: pos.g, s });
      const next = groups[pos.g + step];
      if (next) return setPos({ g: pos.g + step, s: step > 0 ? firstUnseen(next, seen) : wholeGroup ? 0 : next.stories.length - 1 });
      if (step > 0) return close();
      restartStory(story);
      setWaiting(false);
    },
    [pos, group, groups, seen, story, close],
  );

  /* ---------- El reproductor se calla mientras se miran historias, y sigue al cerrar ---------- */
  const { isPlaying, toggle } = player;
  const resume = useRef(false);
  useEffect(() => {
    if (!isPlaying) return;
    resume.current = true;
    toggle();
  }, [isPlaying, toggle]);
  const toggleRef = useRef(toggle);
  useEffect(() => {
    toggleRef.current = toggle;
  }, [toggle]);
  useEffect(
    () => () => {
      stopStory();
      if (resume.current) toggleRef.current();
    },
    [],
  );

  /* ---------- Sonido ---------- */
  useEffect(() => {
    if (stopped) {
      storyAudio().pause();
      return;
    }
    let alive = true;
    playStory(story).then(
      () => alive && setWaiting(false),
      (err: unknown) => {
        if (!alive) return;
        const name = (err as { name?: string } | null)?.name;
        if (name === "AbortError") return; // se pasó a otra antes de que cargue
        setWaiting(false);
        // El navegador pide un toque para sonar: queda en pausa con el botón de play a la vista.
        if (name === "NotAllowedError") setPaused(true);
        else setFailed(true);
      },
    );
    return () => {
      alive = false;
    };
  }, [story, stopped]);

  const seenRef = useRef(onSeen);
  useEffect(() => {
    seenRef.current = onSeen;
  }, [onSeen]);
  const uid = me?.id;
  useEffect(() => {
    markSeen(story, uid);
    seenRef.current?.(story.id);
  }, [story, uid]);

  // Avance: se pinta directo en la pantalla (60 veces por segundo) sin volver a dibujar todo.
  useEffect(() => {
    let raf = 0;
    const a = storyAudio();
    const tick = () => {
      const t = storyElapsed(story);
      const part = Math.min(1, t / story.duration_s);
      if (bar.current) bar.current.style.transform = `scaleX(${part})`;
      if (wave.current) wave.current.style.clipPath = `inset(0 ${(1 - part) * 100}% 0 0)`;
      if (!stopped && t > 0 && (part >= 1 || a.ended)) return go(1);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [story, stopped, go]);

  // Si se cambia de app o de pestaña, queda en pausa.
  useEffect(() => {
    const onHide = () => document.hidden && setPaused(true);
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  /* ---------- Gestos ---------- */
  const press = useRef<{ x: number; y: number; timer: ReturnType<typeof setTimeout>; held: boolean } | null>(null);
  const skipClick = useRef(false);

  function onPointerDown(e: PointerEvent) {
    if (e.button !== 0) return;
    skipClick.current = false;
    const p = {
      x: e.clientX,
      y: e.clientY,
      held: false,
      timer: setTimeout(() => {
        p.held = true;
        setHolding(true);
      }, HOLD_MS),
    };
    press.current = p;
  }

  function endPress(e: PointerEvent, cancelled = false) {
    const p = press.current;
    press.current = null;
    if (!p) return;
    clearTimeout(p.timer);
    setHolding(false);
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    if (p.held) skipClick.current = true;
    if (cancelled) return;
    if (dy > 80 && dy > Math.abs(dx)) {
      skipClick.current = true;
      close();
    } else if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) {
      skipClick.current = true;
      go(dx < 0 ? 1 : -1, true);
    }
  }

  function onStageClick(e: React.MouseEvent<HTMLDivElement>) {
    if (skipClick.current) {
      skipClick.current = false;
      return;
    }
    if (paused) return setPaused(false);
    const box = e.currentTarget.getBoundingClientRect();
    go(e.clientX - box.left < box.width * 0.3 ? -1 : 1);
  }

  // Se escucha en el documento: al cerrar una hoja el foco puede quedar fuera del visor.
  useEffect(() => {
    if (sheet) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === " " && !(e.target as HTMLElement).closest("button,a")) {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [sheet, go]);

  /* ---------- Acciones ---------- */
  function leaveFor(path: string) {
    close();
    router.push(path);
  }

  function listenFull() {
    if (!story.track) return;
    resume.current = false;
    const t = toPlayerTrack(story.track);
    stopStory();
    player.play(t, [t]);
    leaveFor(`/tema/${story.track.id}`);
  }

  async function remove() {
    if (!me) return;
    try {
      await deleteStory(story, me.id);
    } catch (err) {
      toast.error(friendlyError(err));
      return;
    }
    toast("Historia borrada.");
    onDeleted?.(story.id);
    const left = group.stories.filter((s) => s.id !== story.id);
    if (!left.length) return close();
    setWaiting(true);
    setGroups((list) => list.map((g, i) => (i === pos.g ? { ...g, stories: left } : g)));
    setPos({ g: pos.g, s: Math.min(pos.s, left.length - 1) });
  }

  const title = storyTitle(story);
  const by = story.track && story.track.user_id !== story.user_id ? story.track.profile?.username : null;
  const data = [story.track?.bpm && `${story.track.bpm} bpm`, story.track?.musical_key].filter(Boolean).join(" · ");
  const iconButton = "flex size-10 items-center justify-center rounded-md text-foreground transition-colors hover:bg-elevated";

  return (
    <DialogPrimitive.Root open onOpenChange={(o) => !o && close()}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-background" />
        <DialogPrimitive.Content
          ref={content}
          tabIndex={-1}
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            content.current?.focus();
          }}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed inset-0 z-50 flex items-center justify-center gap-4 outline-none"
        >
          <DialogPrimitive.Title className="sr-only">
            {group.highlight ? `Destacada ${group.highlight}` : "Historia"} de @{group.author.username}: {title}
          </DialogPrimitive.Title>

          <SideArrow label="Historia anterior" onClick={() => go(-1)}>
            <ChevronLeft strokeWidth={1.5} />
          </SideArrow>

          <article
            className="relative flex size-full max-w-lg flex-col lg:h-[min(820px,94dvh)] lg:w-[440px] lg:overflow-hidden lg:rounded-lg lg:bg-card"
            style={{ paddingTop: "env(safe-area-inset-top)", paddingBottom: "env(safe-area-inset-bottom)" }}
          >
            {/* ---------- Avance, uno por fragmento ---------- */}
            <div className="flex gap-1 px-3 pt-3" aria-hidden>
              {group.stories.map((s, i) => (
                <span key={s.id} className="h-[3px] flex-1 overflow-hidden rounded-full bg-raised">
                  <span
                    key={i === pos.s ? "now" : "still"}
                    ref={i === pos.s ? bar : undefined}
                    className={cn("block size-full origin-left", i === pos.s ? "bg-primary" : "bg-chip")}
                    style={{ transform: `scaleX(${i < pos.s ? 1 : 0})` }}
                  />
                </span>
              ))}
            </div>

            <header className="flex items-center gap-3 py-2 pr-2 pl-3">
              <Link
                href={`/u/${group.author.username}`}
                onClick={close}
                className="flex min-w-0 flex-1 items-center gap-2.5"
              >
                <PeerAvatar peer={group.author} className="size-9" />
                <span className="flex min-w-0 flex-col leading-tight">
                  <span className="truncate text-sm font-semibold">{group.highlight ?? group.author.username}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {group.highlight ? `@${group.author.username} · ` : ""}
                    {timeAgo(story.created_at)}
                    {mine && !isLive(story) ? " · en tu archivo" : ""}
                  </span>
                </span>
              </Link>
              {mine ? (
                <button type="button" aria-label="Borrar historia" className={iconButton} onClick={() => setSheet("delete")}>
                  <Trash2 className="size-[18px]" strokeWidth={1.5} />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Denunciar historia"
                  className={iconButton}
                  onClick={() => requireAccount("denunciar", () => setSheet("report")) || close()}
                >
                  <Flag className="size-[18px]" strokeWidth={1.5} />
                </button>
              )}
              <button type="button" aria-label="Cerrar" className={iconButton} onClick={close}>
                <X className="size-5" strokeWidth={1.5} />
              </button>
            </header>

            {/* ---------- La historia: toda esta zona se toca ---------- */}
            <div
              className="flex min-h-0 flex-1 touch-none flex-col items-center justify-center gap-6 px-gutter py-3 select-none [-webkit-touch-callout:none]"
              onPointerDown={onPointerDown}
              onPointerUp={(e) => endPress(e)}
              onPointerCancel={(e) => endPress(e, true)}
              onPointerLeave={(e) => e.pointerType === "mouse" && endPress(e, true)}
              onClick={onStageClick}
            >
              <div className="relative flex min-h-0 w-full flex-1 items-center justify-center [container-type:size]">
                <div className="pointer-events-none relative size-[min(100cqw,100cqh,400px)]">
                  <Cover id={story.track_id ?? story.id} title={title} src={storyCoverUrl(story)} alt="" className="size-full rounded-lg" />
                  {(waiting || paused || failed) && (
                    <span className="absolute inset-0 flex items-center justify-center">
                      <span className="flex size-14 items-center justify-center rounded-full bg-background/80 text-foreground">
                        {failed ? (
                          <X className="size-6" strokeWidth={1.5} />
                        ) : paused ? (
                          <Play className="size-6 translate-x-[2px] fill-current" strokeWidth={0} />
                        ) : (
                          <Loader2 className="size-6 animate-spin" strokeWidth={1.5} />
                        )}
                      </span>
                    </span>
                  )}
                </div>
              </div>

              <div className="pointer-events-none flex w-full max-w-[400px] flex-col gap-4">
                <StoryWave peaks={story.peaks} played={wave} />
                <div className="flex flex-col gap-1">
                  <p className="font-heading truncate text-xl leading-tight">{title}</p>
                  <p className="truncate text-sm text-muted-foreground">
                    {by ? `@${by}` : story.track ? "Tema propio" : "Adelanto, todavía no está subido"}
                    {data && <span className="data text-xs"> · {data}</span>}
                  </p>
                </div>
                {failed ? (
                  <p role="alert" className="text-sm text-destructive">
                    No se pudo reproducir. Tocá para pasar a la siguiente.
                  </p>
                ) : (
                  story.caption && <p className="line-clamp-3 text-base break-words">{story.caption}</p>
                )}
              </div>
            </div>

            {/* ---------- Acciones ---------- */}
            <footer className="flex min-h-[68px] items-center gap-2 px-gutter pt-1 pb-4">
              {story.track && (
                <Button className="flex-1" onClick={listenFull}>
                  <Play className="fill-current" strokeWidth={0} /> Escuchar entero
                </Button>
              )}
              {mine ? (
                <>
                  <Button variant="outline" className="flex-1 px-3" onClick={() => setSheet("highlight")}>
                    <Bookmark strokeWidth={1.5} /> Destacar
                  </Button>
                  <ViewersButton story={story} onOpen={() => setSheet("viewers")} />
                </>
              ) : (
                <Button
                  variant="outline"
                  className="flex-1"
                  disabled={chat.opening}
                  onClick={() => {
                    chat.open(story.user_id);
                    close();
                  }}
                >
                  <MessageCircle strokeWidth={1.5} /> Mensaje
                </Button>
              )}
            </footer>
          </article>

          <SideArrow label="Historia siguiente" onClick={() => go(1)}>
            <ChevronRight strokeWidth={1.5} />
          </SideArrow>

          <ViewersSheet story={story} open={sheet === "viewers"} onOpenChange={(o) => !o && setSheet(null)} />
          {mine && (
            <AddToHighlightSheet
              story={story}
              open={sheet === "highlight"}
              onOpenChange={(o) => !o && setSheet(null)}
              onChanged={onHighlighted}
            />
          )}
          <ReportDialog target={{ type: "story", id: story.id }} open={sheet === "report"} onOpenChange={(o) => !o && setSheet(null)} />
          <ConfirmDialog
            open={sheet === "delete"}
            onOpenChange={(o) => !o && setSheet(null)}
            destructive
            title="¿Borrar esta historia?"
            description="Se borra para todos y también de tus destacadas. No se puede deshacer."
            confirmLabel="Borrar"
            onConfirm={remove}
          />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function SideArrow({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="hidden size-12 shrink-0 items-center justify-center rounded-full bg-elevated text-foreground transition-colors hover:bg-raised lg:flex [&_svg]:size-6"
    >
      {children}
    </button>
  );
}

/** Onda real del fragmento; la parte que ya sonó, en naranja. */
function StoryWave({ peaks, played }: { peaks: number[] | null; played: React.Ref<HTMLDivElement> }) {
  if (!peaks?.length) return null;
  const bars = (tone: string) =>
    peaks.map((p, i) => <span key={i} className={cn("flex-1 rounded-full", tone)} style={{ height: `${Math.max(6, p)}%` }} />);
  return (
    <div className="relative h-12 w-full" aria-hidden>
      <div className="absolute inset-0 flex items-center gap-[3px]">{bars("bg-wave")}</div>
      <div ref={played} className="absolute inset-0 flex items-center gap-[3px]" style={{ clipPath: "inset(0 100% 0 0)" }}>
        {bars("bg-primary")}
      </div>
    </div>
  );
}

function ViewersButton({ story, onOpen }: { story: Story; onOpen: () => void }) {
  const viewers = useAsync(() => getViewers(story.id), [story.id]);
  const n = viewers.data?.length;
  return (
    <Button variant="outline" className="px-4" aria-label={`Visto por ${n ?? 0}`} onClick={onOpen}>
      <Eye strokeWidth={1.5} /> <span className="data">{n ?? "—"}</span>
    </Button>
  );
}

function ViewersSheet({ story, open, onOpenChange }: { story: Story; open: boolean; onOpenChange: (o: boolean) => void }) {
  const viewers = useAsync(() => (open ? getViewers(story.id) : Promise.resolve([])), [story.id, open]);
  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="gap-1 px-gutter pt-5">
          <DrawerTitle className="text-left text-xl">Visto por</DrawerTitle>
          <DrawerDescription className="text-left">Solo cuenta gente con cuenta, y solo lo ves vos.</DrawerDescription>
        </DrawerHeader>
        <ul className="flex max-h-[50vh] min-h-32 flex-col overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {viewers.data?.map((v) => (
            <li key={v.viewer.username} className="flex items-center gap-3 py-2">
              <PeerAvatar peer={v.viewer} />
              <span className="min-w-0 flex-1 truncate text-sm font-semibold">@{v.viewer.username}</span>
              <span className="text-xs text-muted-foreground">{timeAgo(v.created_at)}</span>
            </li>
          ))}
          {viewers.error && <li className="py-3 text-sm text-destructive">{viewers.error}</li>}
          {viewers.data?.length === 0 && <li className="py-3 text-sm text-muted-foreground">Todavía no la vio nadie.</li>}
        </ul>
      </DrawerContent>
    </Drawer>
  );
}
