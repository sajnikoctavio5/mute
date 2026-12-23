import { AutoCover } from "@/components/tracks/auto-cover";
import { cn } from "@/lib/utils";

/** Portada de un tema. Sin portada: tapa automática (un vinilo en los tonos de la interfaz). */
export function Cover({
  src,
  alt,
  id,
  title,
  showTitle,
  className,
}: {
  src: string | null;
  alt: string;
  id: string;
  title: string;
  /** Escribe el título en la tapa automática (grillas sin texto al lado). */
  showTitle?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("relative aspect-square shrink-0 overflow-hidden rounded-md bg-elevated", className)}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element -- portadas de Supabase Storage
        <img src={src} alt={alt} className="size-full object-cover" loading="lazy" decoding="async" />
      ) : (
        <AutoCover id={id} title={title} showTitle={showTitle} />
      )}
    </div>
  );
}
