import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type TagProps = ComponentProps<"span"> & {
  /** Chip activo/seleccionado: fondo claro. */
  active?: boolean;
  /** Para datos (BPM, tonalidad): usa la fuente mono. */
  mono?: boolean;
};

const base = "inline-flex h-7 shrink-0 items-center rounded-sm border px-2.5 text-xs whitespace-nowrap";
const look = (active?: boolean) =>
  active ? "border-chip bg-chip font-medium text-background" : "border-wave text-chip";

/** Tag con borde: géneros, moods, BPM, tonalidad. */
export function Tag({ active, mono, className, ...props }: TagProps) {
  return <span className={cn(base, look(active), mono && "data tracking-tight", className)} {...props} />;
}

type ChipButtonProps = ComponentProps<"button"> & { active?: boolean; mono?: boolean };

/** Igual que Tag pero tocable (filtros). */
export function ChipButton({ active, mono, className, type = "button", children, ...props }: ChipButtonProps) {
  return (
    <button
      type={type}
      aria-pressed={active}
      className={cn(
        base,
        "h-8 px-3 text-[13px] transition-colors",
        look(active),
        !active && "hover:border-muted-foreground",
        mono && "data tracking-tight",
        "gap-1.5",
        className,
      )}
      {...props}
    >
      {/* LED del botón, como una tecla de 808: prendido cuando el filtro está activo */}
      {active && <span className="size-1.5 shrink-0 rounded-[1px] bg-primary" aria-hidden />}
      {children}
    </button>
  );
}
