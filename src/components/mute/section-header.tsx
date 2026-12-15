import type { ReactNode } from "react";

import { LabelChip } from "@/components/mute/eyebrow";

type SectionHeaderProps = {
  /** Número de sección, se muestra grande y solo con contorno ("01"). */
  index?: string;
  label: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
};

/**
 * Encabezado de sección: número grande en contorno, etiqueta con borde,
 * título expandido y bajada opcional.
 */
export function SectionHeader({ index, label, title, lead, action }: SectionHeaderProps) {
  return (
    <header className="flex flex-col gap-2.5 sm:gap-4">
      <div className="flex items-end gap-3">
        {index && (
          <span aria-hidden className="font-display-expanded text-outline -mb-1 text-[2.5rem] select-none sm:text-index">
            {index}
          </span>
        )}
        <LabelChip className={index ? "mb-1" : undefined}>{label}</LabelChip>
      </div>
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-display-expanded text-[1.375rem] leading-none sm:text-title">{title}</h2>
        {action}
      </div>
      {lead && <p className="max-w-xl text-lead text-muted-foreground">{lead}</p>}
    </header>
  );
}
