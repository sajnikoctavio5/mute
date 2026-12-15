import type { ReactNode } from "react";

import { ConsoleOffArt, UnpluggedArt } from "@/components/mute/studio-icons";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/** Esqueleto de una tarjeta de beat mientras carga. */
export function TrackCardSkeleton() {
  return (
    <div className="flex gap-4 rounded-lg border border-border bg-card p-3.5">
      <Skeleton className="size-[76px] rounded-sm bg-elevated" />
      <div className="flex flex-1 flex-col justify-between gap-2 py-1">
        <Skeleton className="h-4 w-2/3 bg-elevated" />
        <Skeleton className="h-3 w-1/3 bg-elevated" />
        <Skeleton className="h-6 w-1/2 bg-elevated" />
      </div>
    </div>
  );
}

/** Mensaje para listas vacías: corto, con onda, con un dibujo de estudio (consola apagada). */
export function EmptyState({
  title,
  children,
  action,
  className,
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-start gap-4 rounded-lg border border-dashed border-wave px-5 py-6 sm:flex-row sm:items-center sm:gap-5",
        className,
      )}
    >
      <ConsoleOffArt />
      <div className="flex flex-col items-start gap-3">
        <p className="font-semibold">{title}</p>
        {children && <p className="text-sm text-muted-foreground">{children}</p>}
        {action}
      </div>
    </div>
  );
}

/** Error al cargar (cable desenchufado), con botón para reintentar. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-lg border border-destructive/40 px-5 py-5 sm:flex-row sm:items-center sm:gap-5">
      <UnpluggedArt />
      <div className="flex flex-col items-start gap-3">
        <p className="text-sm">{message}</p>
        {onRetry && (
          <button type="button" onClick={onRetry} className="section-label text-chip underline underline-offset-4">
            Reintentar
          </button>
        )}
      </div>
    </div>
  );
}
