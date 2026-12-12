import { Disc3 } from "lucide-react";

import { cn } from "@/lib/utils";

/** Portada de un tema. Sin portada: placeholder gris elevado con un disco de línea fina. */
export function Cover({
  src,
  alt,
  className,
  iconSize = "size-7",
}: {
  src: string | null;
  alt: string;
  className?: string;
  iconSize?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex aspect-square shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-elevated",
        className,
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- portadas de Supabase Storage
        <img src={src} alt={alt} className="size-full object-cover" loading="lazy" decoding="async" />
      ) : (
        <Disc3 className={cn("text-wave", iconSize)} strokeWidth={1} aria-hidden />
      )}
    </div>
  );
}
