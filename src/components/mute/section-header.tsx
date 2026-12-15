import type { ReactNode } from "react";

type SectionHeaderProps = {
  /** Ya no se muestra: Octa pidió no numerar secciones. Se deja para no romper llamados viejos. */
  index?: string;
  label?: string;
  title: ReactNode;
  lead?: ReactNode;
  action?: ReactNode;
};

/** Encabezado de sección: etiqueta chica arriba, título en Instrument Sans y bajada opcional. */
export function SectionHeader({ label, title, lead, action }: SectionHeaderProps) {
  return (
    <header className="flex flex-col gap-1">
      {label && <span className="section-label">{label}</span>}
      <div className="flex items-end justify-between gap-4">
        <h2 className="font-heading text-xl leading-tight">{title}</h2>
        {action}
      </div>
      {lead && <p className="mt-1 max-w-xl text-[0.9375rem] text-muted-foreground">{lead}</p>}
    </header>
  );
}
