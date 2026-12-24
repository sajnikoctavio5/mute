import type { SVGProps } from "react";

import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
  Íconos y dibujos propios de MUTE (línea fina, estilo estudio).
  - Posteos: micrófono (busco cantante), pad (busco beat), cables cruzados (colaboración) y megáfono (posteo).
  - Estados vacíos: consola apagada y cable desenchufado.
*/

type IconProps = SVGProps<SVGSVGElement> & { strokeWidth?: number };

function Base({ children, className, strokeWidth = 1.5, ...props }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn("size-4 shrink-0", className)}
      {...props}
    >
      {children}
    </svg>
  );
}

/** Micrófono de estudio con su araña: "busco cantante". */
export function MicIcon(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="9" y="2.5" width="6" height="10" rx="3" />
      <path d="M9 6.5h2M9 9h2" />
      <path d="M6 10.5a6 6 0 0 0 12 0" />
      <path d="M12 16.5v4M8.5 20.5h7" />
    </Base>
  );
}

/** Pad de 3 × 3 con uno encendido: "busco beat". */
export function PadIcon(props: IconProps) {
  return (
    <Base {...props}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      {[0, 1, 2].flatMap((r) =>
        [0, 1, 2].map((c) => (
          <rect
            key={`${r}${c}`}
            x={5.6 + c * 4.6}
            y={5.6 + r * 4.6}
            width="3.6"
            height="3.6"
            rx="0.6"
            fill={r === 1 && c === 1 ? "currentColor" : "none"}
          />
        )),
      )}
    </Base>
  );
}

/** Dos cables de plug que se cruzan: "colaboración". */
export function CablesIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3 5c6 0 6 14 12 14h3" />
      <path d="M3 19c6 0 6-14 12-14h3" />
      <path d="M18 3.5h2.5v3H18ZM18 17.5h2.5v3H18Z" />
    </Base>
  );
}

/** Megáfono: "posteo" general. */
export function MegaphoneIcon(props: IconProps) {
  return (
    <Base {...props}>
      <path d="M3.5 10v4h3l8 4.5v-13l-8 4.5Z" />
      <path d="M6.5 14l1.2 5h2.3l-1-4.4" />
      <path d="M18 9.5a3.5 3.5 0 0 1 0 5M20 7.5a6.5 6.5 0 0 1 0 9" />
    </Base>
  );
}

export const kindIcon: Record<Post["kind"], (p: IconProps) => React.JSX.Element> = {
  cantante: MicIcon,
  beat: PadIcon,
  colab: CablesIcon,
  otro: MegaphoneIcon,
};

/** Consola apagada: faders abajo, LEDs grises. Para listas vacías. */
export function ConsoleOffArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 72" fill="none" aria-hidden className={cn("h-14 w-auto shrink-0 text-wave", className)}>
      <rect x="2" y="6" width="116" height="62" rx="5" stroke="currentColor" strokeWidth="1.5" />
      <path d="M2 18h116" stroke="currentColor" strokeWidth="1.2" />
      {[0, 1, 2, 3, 4, 5].map((i) => {
        const x = 14 + i * 18;
        return (
          <g key={i}>
            <circle cx={x} cy="12" r="1.8" fill="currentColor" />
            <path d={`M${x} 24v36`} stroke="currentColor" strokeWidth="1.2" />
            <rect x={x - 5} y="55" width="10" height="5" rx="1" fill="var(--card)" stroke="currentColor" strokeWidth="1.2" />
          </g>
        );
      })}
      {/* El botón de mute, prendido: lo único naranja */}
      <rect x="100" y="9" width="10" height="6" rx="1" fill="var(--primary)" />
    </svg>
  );
}

/** Cable desenchufado: el plug quedó afuera del jack. Para errores de conexión. */
export function UnpluggedArt({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 72" fill="none" aria-hidden className={cn("h-14 w-auto shrink-0 text-wave", className)}>
      {/* Panel con el jack */}
      <rect x="80" y="14" width="36" height="44" rx="4" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="98" cy="36" r="7" stroke="currentColor" strokeWidth="1.5" />
      <circle cx="98" cy="36" r="2.5" fill="currentColor" />
      {/* Plug afuera */}
      <path d="M4 50c14 0 18-14 32-14h8" stroke="currentColor" strokeWidth="1.5" />
      <rect x="44" y="31" width="14" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
      <path d="M58 36h9" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" />
      {/* Chispa de que no llega señal */}
      <path d="M72 27l-2 4M74 36h-3M72 45l-2-4" stroke="var(--primary)" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}
