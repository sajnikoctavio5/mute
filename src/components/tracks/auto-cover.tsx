import { cn } from "@/lib/utils";

function hash(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Surcos del vinilo: anillos finos con dos cortes más anchos, en un lugar distinto para cada tema. */
function grooves(id: string) {
  const h = hash(id);
  const cuts = [2 + ((h >>> 13) % 3), 6 + ((h >>> 19) % 3)];
  return Array.from({ length: 10 }, (_, i) => ({ r: 17 + i * 2.1, cut: cuts.includes(i) }));
}

/**
 * Tapa automática para los temas sin portada: un vinilo en los tonos de la interfaz, sin colores.
 * Con `showTitle` escribe el título, para las grillas donde no aparece al lado de la tapa.
 */
export function AutoCover({ id, title, showTitle = false, className }: { id: string; title: string; showTitle?: boolean; className?: string }) {
  return (
    <div className={cn("relative size-full overflow-hidden bg-elevated", className)} aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" className="size-full">
        <circle cx="50" cy="50" r="39" className="fill-background" />
        {grooves(id).map(({ r, cut }) => (
          <circle key={r} cx="50" cy="50" r={r} fill="none" strokeWidth={cut ? 0.9 : 0.35} className={cut ? "stroke-raised" : "stroke-elevated"} />
        ))}
        <circle cx="50" cy="50" r="12.5" className="fill-chip" />
        <circle cx="50" cy="50" r="1.6" className="fill-background" />
      </svg>
      {showTitle && <span className="absolute inset-x-2 top-2 truncate text-left text-xs font-semibold text-foreground">{title}</span>}
    </div>
  );
}
