"use client";

import { Reorder, useDragControls } from "framer-motion";
import { GripVertical, ListX, X } from "lucide-react";

import { Equalizer } from "@/components/tracks/equalizer";
import { Cover } from "@/components/tracks/cover";
import {
  usePlayer,
  type PlayerTrack,
} from "@/components/player/player-provider";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";

function Row({
  track,
  onPlay,
  onRemove,
}: {
  track: PlayerTrack;
  onPlay: () => void;
  onRemove: () => void;
}) {
  const controls = useDragControls();
  return (
    <Reorder.Item
      value={track.id}
      dragListener={false}
      dragControls={controls}
      className="flex items-center gap-2 rounded-md bg-popover py-1.5 pr-1 pl-1"
      whileDrag={{ scale: 1.02, boxShadow: "0 8px 24px #00000066" }}
    >
      <button
        type="button"
        onClick={onPlay}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <Cover
          src={track.coverUrl}
          alt=""
          className="size-11 rounded-xs"
          iconSize="size-4"
        />
        <span className="flex min-w-0 flex-col">
          <span className="truncate text-sm font-semibold">{track.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            @{track.username}
          </span>
        </span>
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Sacar ${track.title} de la cola`}
        className="flex size-9 items-center justify-center rounded-sm text-muted-foreground hover:bg-elevated hover:text-foreground"
      >
        <X className="size-4" strokeWidth={1.5} />
      </button>
      <span
        onPointerDown={(e) => controls.start(e)}
        aria-label={`Arrastrá para mover ${track.title}`}
        className="flex size-9 cursor-grab touch-none items-center justify-center rounded-sm text-muted-foreground active:cursor-grabbing"
      >
        <GripVertical className="size-4" strokeWidth={1.5} />
      </span>
    </Reorder.Item>
  );
}

/** La cola, como en Spotify: lo que suena y lo que viene; se ordena arrastrando y se saca con la cruz. */
export function QueueSheet({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { current, isPlaying, upNext, reorderUpNext, removeFromQueue, play } =
    usePlayer();
  const byId = new Map(upNext.map((t) => [t.id, t]));
  const ids = upNext.map((t) => t.id);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[85dvh] max-w-lg">
        <DrawerHeader className="items-start gap-2 px-gutter pt-6 text-left">
          <DrawerTitle className="font-display-expanded text-left text-2xl">
            Cola
          </DrawerTitle>
          <DrawerDescription className="text-left">
            Arrastrá desde las rayitas para cambiar el orden.
          </DrawerDescription>
        </DrawerHeader>
        <div
          className="flex flex-col gap-5 overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
          data-vaul-no-drag
        >
          {current && (
            <section className="flex flex-col gap-2">
              <span className="section-label">Sonando</span>
              <div className="flex items-center gap-3 rounded-md border border-primary/40 bg-card p-2">
                <Cover
                  src={current.coverUrl}
                  alt=""
                  className="size-11 rounded-xs"
                  iconSize="size-4"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 truncate text-sm font-semibold text-primary">
                    <Equalizer playing={isPlaying} /> {current.title}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    @{current.username}
                  </span>
                </span>
              </div>
            </section>
          )}
          <section className="flex flex-col gap-2">
            <span className="section-label">A continuación</span>
            {ids.length === 0 ? (
              <p className="flex items-center gap-2 rounded-md border border-dashed border-wave px-4 py-5 text-sm text-muted-foreground">
                <ListX className="size-4" strokeWidth={1.5} /> No viene nada.
                Sumá temas con el + de cada tema.
              </p>
            ) : (
              <Reorder.Group
                axis="y"
                values={ids}
                onReorder={reorderUpNext}
                className="flex flex-col gap-1"
              >
                {ids.map((id) => {
                  const t = byId.get(id)!;
                  return (
                    <Row
                      key={id}
                      track={t}
                      onRemove={() => removeFromQueue(id)}
                      onPlay={() =>
                        play(t, [...(current ? [current] : []), ...upNext])
                      }
                    />
                  );
                })}
              </Reorder.Group>
            )}
          </section>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
