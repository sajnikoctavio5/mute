import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/** Campo de formulario: etiqueta en mayúsculas chicas, control y una ayuda o error debajo. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  optional,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: ReactNode;
  error?: string | null;
  optional?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={htmlFor} className="section-label flex items-baseline gap-2 text-muted-foreground">
        {label}
        {optional && <span className="normal-case tracking-normal text-wave">(opcional)</span>}
      </Label>
      {children}
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-sm text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

/** Clases comunes para inputs y textareas: misma altura y fondo que el resto de MUTE. */
export const inputClass = "h-11 rounded-md bg-card text-base md:text-[0.9375rem] dark:bg-card";
export const textareaClass = "min-h-28 rounded-md bg-card text-base md:text-[0.9375rem] dark:bg-card";
