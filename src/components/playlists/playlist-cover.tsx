import { ListMusic } from "lucide-react";

import { publicUrl } from "@/lib/supabase";
import type { Playlist } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Tapa de una playlist: la foto propia si la tiene; si no, un mosaico con las tapas de los
 * primeros 4 temas; si tampoco hay, una tapa tipográfica con el nombre.
 */
export function PlaylistCover({
  playlist,
  covers,
  className,
  big = false,
}: {
  playlist: Pick<Playlist, "name" | "cover_path">;
  /** Tapas de los primeros temas (rutas de Storage). */
  covers?: (string | null)[];
  className?: string;
  big?: boolean;
}) {
  const own = publicUrl("covers", playlist.cover_path);
  const tiles = (covers ?? [])
    .map((c) => publicUrl("covers", c))
    .filter((u): u is string => !!u)
    .slice(0, 4);
  const base = cn(
    "relative aspect-square shrink-0 overflow-hidden rounded-md border border-border bg-card",
    className,
  );

  if (own) {
    return (
      <div className={base}>
        {/* eslint-disable-next-line @next/next/no-img-element -- tapas de Supabase Storage */}
        <img
          src={own}
          alt=""
          className="size-full object-cover"
          loading="lazy"
          decoding="async"
        />
      </div>
    );
  }
  if (tiles.length > 0) {
    // Con 4 tapas, mosaico de 2 × 2; con menos, la primera entera.
    const grid = tiles.length >= 4 ? tiles : [tiles[0]];
    return (
      <div
        className={cn(
          base,
          grid.length === 4 && "grid grid-cols-2 grid-rows-2",
        )}
      >
        {grid.map((src, i) => (
          // eslint-disable-next-line @next/next/no-img-element -- tapas de Supabase Storage
          <img
            key={i}
            src={src}
            alt=""
            className="size-full object-cover"
            loading="lazy"
            decoding="async"
          />
        ))}
      </div>
    );
  }
  return (
    <div className={cn(base, "flex flex-col justify-between p-[8%]")}>
      <ListMusic
        className={cn("text-primary", big ? "size-8" : "size-4")}
        strokeWidth={1.5}
        aria-hidden
      />
      <span
        className={cn(
          "font-display-expanded line-clamp-3 leading-[0.95] break-words text-foreground",
          big ? "text-2xl sm:text-3xl" : "text-[11px]",
        )}
      >
        {playlist.name}
      </span>
    </div>
  );
}
