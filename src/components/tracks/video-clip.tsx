"use client";

import { ExternalLink } from "lucide-react";

import { cn } from "@/lib/utils";
import { parseVideoUrl, VIDEO_PROVIDER_LABEL } from "@/lib/video";

/**
  Videoclip embebido en la página del tema. El video vive en YouTube, TikTok o Instagram:
  acá solo se muestra su reproductor. Horizontal ocupa todo el ancho; vertical (Shorts, TikTok, Reels)
  va angosto y centrado, como en el celu.
*/
export function VideoClip({ url, title, className }: { url: string | null | undefined; title: string; className?: string }) {
  const video = parseVideoUrl(url);
  if (!video) return null;
  const label = VIDEO_PROVIDER_LABEL[video.provider];

  return (
    <section className={cn("flex flex-col gap-3", className)} aria-label="Videoclip">
      <div className="flex items-center justify-between gap-3">
        <span className="section-label">Videoclip</span>
        <a
          href={video.watchUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          Ver en {label} <ExternalLink className="size-3" strokeWidth={1.5} />
        </a>
      </div>
      <div
        className={cn(
          "overflow-hidden rounded-md border border-border bg-elevated",
          video.vertical ? "mx-auto w-full max-w-[340px]" : "w-full",
          // Instagram suma su encabezado y pie al video, por eso necesita más alto que 9:16.
          video.provider === "instagram" ? "aspect-[9/16.5]" : video.vertical ? "aspect-[9/16]" : "aspect-video",
        )}
      >
        <iframe
          src={video.embedUrl}
          title={`Videoclip de ${title} en ${label}`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="size-full border-0"
        />
      </div>
    </section>
  );
}
