import { contrastOn, COVER_COLORS } from "@/lib/cover-colors";
import { cn } from "@/lib/utils";

/* Quedan afuera los que ya significan algo en la interfaz (naranja, verde) y los que se pierden contra el fondo. */
const AUTO_COLORS = COVER_COLORS.filter((c) => ["papel", "amarillo", "bordo", "azul", "marino", "oliva", "rosa", "hueso"].includes(c.id));

function hash(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h;
}

/** Ancho aproximado de una palabra en Archivo expandida mayúscula (1 = el tamaño de la letra). */
function wordWidth(word: string) {
  return Array.from(word).reduce((w, c) => w + (/[ií1.,:;'!|]/i.test(c) ? 0.45 : /[mw]/i.test(c) ? 1.25 : 0.96), 0);
}

/** Tamaño del título en % del ancho de la tapa: lo más grande que entra sin cortar la palabra más larga. */
function titleSize(title: string) {
  const longest = Math.max(...title.split(/\s+/).map(wordWidth));
  const byWord = 84 / longest;
  const byLength = 62 / Math.sqrt(Math.max(title.length, 1));
  return Math.max(8, Math.min(24, byWord, byLength));
}

/** Dibujos de fondo: disco, barras que se cortan (como el logo) y corte en diagonal. */
const ART = [
  <g key="disco" fill="none" stroke="currentColor" strokeWidth="5">
    <circle cx="74" cy="82" r="10" />
    <circle cx="74" cy="82" r="24" />
    <circle cx="74" cy="82" r="38" />
    <circle cx="74" cy="82" r="52" />
  </g>,
  <g key="barras" fill="currentColor">
    <rect x="0" y="62" width="9" height="38" />
    <rect x="14" y="46" width="9" height="54" />
    <rect x="28" y="70" width="9" height="30" />
    <rect x="42" y="54" width="9" height="46" />
    <rect x="56" y="78" width="9" height="22" />
    <rect x="70" y="95" width="30" height="5" />
  </g>,
  <path key="corte" d="M100 34V100H12Z" fill="currentColor" />,
];

/**
 * Tapa automática para los temas sin portada: color y dibujo salen del id (siempre los mismos para el mismo tema).
 * En miniaturas muestra solo la inicial, porque el título no se leería.
 */
export function AutoCover({ id, title, className }: { id: string; title: string; className?: string }) {
  const h = hash(id);
  const bg = AUTO_COLORS[(h >>> 13) % AUTO_COLORS.length].hex;
  const name = title.trim() || "?";
  return (
    <div className={cn("@container relative size-full overflow-hidden", className)} style={{ background: bg, color: contrastOn(bg) }} aria-hidden>
      <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 hidden size-full opacity-20 @min-[80px]:block">
        {ART[(h >>> 8) % ART.length]}
      </svg>
      <span
        className="font-display-expanded absolute inset-x-[7%] top-[7%] line-clamp-4 hidden text-left leading-[0.95] break-words @min-[80px]:[display:-webkit-box]"
        style={{ fontSize: `${titleSize(name).toFixed(1)}cqw` }}
      >
        {name}
      </span>
      <span className="font-display-expanded absolute inset-0 flex items-center justify-center text-[56cqw] leading-none @min-[80px]:hidden">
        {Array.from(name)[0]}
      </span>
    </div>
  );
}
