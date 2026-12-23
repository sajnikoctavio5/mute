"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Plus } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { PeerAvatar } from "@/components/chat/peer-avatar";
import { StoryRing } from "@/components/stories/story-ring";
import { StoryViewer, firstUnseen } from "@/components/stories/story-viewer";
import { Skeleton } from "@/components/ui/skeleton";
import { getActiveStories, getFollowedIds, getSeen, type StoryGroup } from "@/lib/stories";
import { playStory } from "@/lib/story-audio";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

/** Fila de círculos arriba del feed: la tuya primero, después las que no escuchaste (y antes, las de quienes seguís). */
export function StoriesBar({ className }: { className?: string }) {
  const router = useRouter();
  const { me, ready, requireAccount } = useAccountGate();
  const uid = me?.id;
  const [open, setOpen] = useState<{ groups: StoryGroup[]; index: number } | null>(null);

  const load = useAsync(async () => {
    if (!ready) return null;
    const groups = await getActiveStories();
    if (!groups) return { groups: null, seen: new Set<string>() };
    const [seen, followed] = await Promise.all([
      getSeen(uid, groups.flatMap((g) => g.stories.map((s) => s.id))),
      uid ? getFollowedIds(uid) : new Set<string>(),
    ]);
    const rank = (g: StoryGroup) => (g.stories.every((s) => seen.has(s.id)) ? 2 : 0) + (followed.has(g.userId) ? 0 : 1);
    // sort es estable: a igual puntaje queda primero el que publicó último.
    return { groups: [...groups].sort((a, b) => rank(a) - rank(b)), seen };
  }, [ready, uid]);

  const groups = load.data?.groups;
  const seen = load.data?.seen;
  const mine = useMemo(() => groups?.find((g) => g.userId === uid) ?? null, [groups, uid]);
  const others = useMemo(() => (groups ?? []).filter((g) => g.userId !== uid), [groups, uid]);

  // Todavía no están activadas en la base, o no hay conexión: Inicio sigue como siempre.
  if (load.error || (load.data && !groups)) return null;

  function show(list: StoryGroup[], index: number) {
    const g = list[index];
    void playStory(g.stories[firstUnseen(g, seen)]).catch(() => undefined);
    setOpen({ groups: list, index });
  }

  const create = () => requireAccount("historia", () => router.push("/historia/nueva"), "/historia/nueva");

  return (
    <section aria-label="Historias" className={className}>
      <ul className="-mx-gutter flex gap-3 overflow-x-auto px-gutter py-3 scrollbar-none">
        <li className="relative w-19 shrink-0">
          <Circle
            label="Tu historia"
            action={mine ? "Ver tu historia" : "Subir una historia"}
            seen={mine ? mine.stories.map(() => true) : []}
            onClick={() => (mine ? show([mine], 0) : create())}
          >
            <PeerAvatar peer={me} className="size-full" />
          </Circle>
          <button
            type="button"
            aria-label="Subir una historia"
            onClick={create}
            className="absolute top-[48px] right-0.5 flex size-6 items-center justify-center rounded-full border-2 border-background bg-chip text-background after:absolute after:-inset-2"
          >
            <Plus className="size-3.5" strokeWidth={2.5} />
          </button>
        </li>
        {!groups
          ? [0, 1, 2, 3].map((i) => (
              <li key={i} className="flex w-19 shrink-0 flex-col items-center gap-2" aria-hidden>
                <Skeleton className="size-19 rounded-full bg-card" />
                <Skeleton className="h-3 w-12 bg-card" />
              </li>
            ))
          : others.map((g, i) => {
              const flags = g.stories.map((s) => !!seen?.has(s.id));
              const allSeen = flags.every(Boolean);
              return (
                <li key={g.key} className="w-19 shrink-0">
                  <Circle
                    label={g.author.username}
                    dim={allSeen}
                    action={`Historia de @${g.author.username}${allSeen ? ", ya escuchada" : ""}`}
                    seen={flags}
                    onClick={() => show(others, i)}
                  >
                    <PeerAvatar peer={g.author} className="size-full" />
                  </Circle>
                </li>
              );
            })}
      </ul>

      {open && (
        <StoryViewer
          groups={open.groups}
          startGroup={open.index}
          seen={seen}
          onSeen={(id) => load.setData((d) => (d ? { ...d, seen: new Set(d.seen).add(id) } : d))}
          onDeleted={(id) =>
            load.setData((d) =>
              d?.groups
                ? {
                    ...d,
                    groups: d.groups
                      .map((g) => ({ ...g, stories: g.stories.filter((s) => s.id !== id) }))
                      .filter((g) => g.stories.length > 0),
                  }
                : d,
            )
          }
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  );
}

function Circle({
  label,
  action,
  seen,
  dim,
  onClick,
  children,
}: {
  label: string;
  action: string;
  seen: boolean[];
  dim?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} aria-label={action} className="group flex w-full flex-col items-center gap-1.5">
      <StoryRing seen={seen} className="size-19 transition-transform duration-150 group-active:scale-95">
        {children}
      </StoryRing>
      <span className={cn("w-full truncate text-center text-xs", dim ? "text-muted-foreground" : "text-foreground")}>{label}</span>
    </button>
  );
}
