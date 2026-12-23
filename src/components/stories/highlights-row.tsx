"use client";

import { useState } from "react";
import { Archive, Pencil, Plus } from "lucide-react";
import { useRouter } from "next/navigation";

import { HighlightEditor } from "@/components/stories/highlight-sheets";
import { StoryViewer } from "@/components/stories/story-viewer";
import { Cover } from "@/components/tracks/cover";
import { isLive, storyCoverUrl, storyTitle, type Highlight, type Story, type StoryGroup } from "@/lib/stories";
import { playStory } from "@/lib/story-audio";
import type { ProfileLite } from "@/lib/types";

/** Destacadas del perfil: historias que quedan para siempre. En el propio, también crear, editar y ver el archivo. */
export function HighlightsRow({
  userId,
  author,
  isMe,
  stories,
  highlights,
  onChanged,
}: {
  userId: string;
  author: ProfileLite;
  isMe: boolean;
  stories: Story[];
  highlights: Highlight[];
  onChanged: () => void;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<StoryGroup | null>(null);
  /** null = cerrado; "new" = nueva; si no, la que se edita. */
  const [editing, setEditing] = useState<Highlight | "new" | null>(null);
  const shown = highlights.filter((h) => h.stories.length > 0);
  const archive = isMe ? stories.filter((s) => !isLive(s)) : [];
  if (!isMe && !shown.length) return null;

  function show(key: string, list: Story[], highlight: string) {
    void playStory(list[0]).catch(() => undefined);
    setOpen({ key, userId, author, stories: list, highlight });
  }

  const circle = "flex size-16 items-center justify-center overflow-hidden rounded-full bg-elevated text-chip transition-colors group-hover:bg-raised";

  return (
    <section aria-label="Destacadas">
      <ul className="-mx-gutter flex gap-4 overflow-x-auto px-gutter py-1 scrollbar-none">
        {isMe && (
          <li>
            <button
              type="button"
              className="group flex w-16 flex-col items-center gap-1.5"
              // Sin historias todavía no hay qué destacar: se arranca por subir una.
              onClick={() => (stories.length ? setEditing("new") : router.push("/historia/nueva"))}
            >
              <span className={circle}>
                <Plus className="size-6" strokeWidth={1.5} />
              </span>
              <span className="text-xs">{stories.length ? "Nueva" : "Historia"}</span>
            </button>
          </li>
        )}
        {shown.map((h) => {
          const first = h.stories[0];
          return (
            <li key={h.id} className="relative w-16 shrink-0">
              <button
                type="button"
                aria-label={`Destacada ${h.name}`}
                className="group flex w-full flex-col items-center gap-1.5"
                onClick={() => show(h.id, h.stories, h.name)}
              >
                <span className={circle}>
                  <Cover id={first.track_id ?? first.id} title={storyTitle(first)} src={storyCoverUrl(first)} alt="" className="size-full rounded-none" />
                </span>
                <span className="w-full truncate text-center text-xs">{h.name}</span>
              </button>
              {isMe && (
                <button
                  type="button"
                  aria-label={`Editar destacada ${h.name}`}
                  className="absolute top-10 -right-1 flex size-6 items-center justify-center rounded-full border-2 border-background bg-raised text-foreground after:absolute after:-inset-1.5"
                  onClick={() => setEditing(h)}
                >
                  <Pencil className="size-3" strokeWidth={2} />
                </button>
              )}
            </li>
          );
        })}
        {archive.length > 0 && (
          <li>
            <button type="button" className="group flex w-16 flex-col items-center gap-1.5" onClick={() => show("archivo", archive, "Archivo")}>
              <span className={circle}>
                <Archive className="size-5" strokeWidth={1.5} />
              </span>
              <span className="text-xs text-muted-foreground">Archivo</span>
            </button>
          </li>
        )}
      </ul>

      {open && (
        <StoryViewer groups={[open]} seen={undefined} onDeleted={onChanged} onHighlighted={onChanged} onClose={() => setOpen(null)} />
      )}
      {editing && (
        <HighlightEditor
          key={editing === "new" ? "new" : editing.id}
          highlight={editing === "new" ? null : editing}
          stories={stories}
          onClose={() => setEditing(null)}
          onSaved={onChanged}
        />
      )}
    </section>
  );
}
