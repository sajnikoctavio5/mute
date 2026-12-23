import { AutoCover } from "@/components/tracks/auto-cover";
import { publicUrl } from "@/lib/supabase";
import type { Playlist } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Tapa de una playlist: la foto propia si la tiene; si no, un mosaico con las tapas de los
 * primeros 4 temas; si tampoco hay, la tapa automática con el nombre.
 */
export function PlaylistCover({
  playlist,
  covers,
  className,
}: {
  playlist: Pick<Playlist, "name" | "cover_path">;
  /** Tapas de los primeros temas (rutas de Storage). */
  covers?: (string | null)[];
  className?: string;
}) {
  const own = publicUrl("covers", playlist.cover_path);
  const tiles = (covers ?? [])
    .map((c) => publicUrl("covers", c))
    .filter((u): u is string => !!u)
    .slice(0, 4);
  const base = cn(
    "relative aspect-square shrink-0 overflow-hidden rounded-md bg-elevated",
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
    <div className={base}>
      <AutoCover id={playlist.name} title={playlist.name} />
    </div>
  );
}
