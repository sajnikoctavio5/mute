"use client";

import { useEffect, useState } from "react";
import { Download, Link2, Share2 } from "lucide-react";
import { toast } from "sonner";

import { InstagramIcon } from "@/components/social/instagram-icon";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { shareLink } from "@/lib/share";

/*
  Hoja "Compartir" de un tema: muestra la tarjeta para historias de Instagram (1080 × 1920,
  la arma /api/historia/[id]) y la manda al menú del celu, o la descarga si el navegador
  no deja compartir archivos. La imagen se baja apenas se abre la hoja: así el toque en
  "Compartir en historia" llama al menú del celu enseguida (Safari lo pide así).
*/

type Story = { file: File; url: string };

function fileName(title: string) {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 40);
  return `mute-${slug || "tema"}.png`;
}

export function ShareSheet({
  track,
  open,
  onOpenChange,
}: {
  track: { id: string; title: string };
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const [story, setStory] = useState<Story | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    let objectUrl: string | null = null;
    setStory(null);
    setFailed(false);
    fetch(`/api/historia/${track.id}`)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => {
        if (!alive) return;
        objectUrl = URL.createObjectURL(blob);
        setStory({ file: new File([blob], fileName(track.title), { type: "image/png" }), url: objectUrl });
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [open, track.id, track.title]);

  const link = typeof window === "undefined" ? "" : `${window.location.origin}/tema/${track.id}`;

  function download(s: Story) {
    const a = document.createElement("a");
    a.href = s.url;
    a.download = s.file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    toast.success("Imagen guardada. Subila a tu historia.");
  }

  async function shareStory() {
    if (!story) return;
    if (navigator.canShare?.({ files: [story.file] })) {
      try {
        await navigator.share({ files: [story.file], title: track.title });
      } catch {
        // canceló
      }
      return;
    }
    download(story);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link copiado. Pegalo en el sticker de enlace.");
    } catch {
      toast.error("No se pudo copiar el link");
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="items-start gap-1 px-gutter pt-5 text-left">
          <DrawerTitle className="font-heading text-left text-2xl">compartir</DrawerTitle>
          <DrawerDescription className="text-left">Subilo a tu historia y sumá el link con el sticker de enlace.</DrawerDescription>
        </DrawerHeader>

        <div className="flex flex-col gap-4 px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {/* Vista previa de la tarjeta 9:16 */}
          <div className="mx-auto aspect-[9/16] h-[min(46vh,420px)] overflow-hidden rounded-md border border-border bg-card">
            {story ? (
              // eslint-disable-next-line @next/next/no-img-element -- es un blob local, no pasa por next/image
              <img src={story.url} alt={`Tarjeta para historia de ${track.title}`} className="size-full object-cover" />
            ) : failed ? (
              <div className="flex size-full items-center justify-center p-4 text-center text-sm text-muted-foreground">
                No se pudo armar la imagen. Probá de nuevo en un rato.
              </div>
            ) : (
              <Skeleton className="size-full rounded-none" />
            )}
          </div>

          <Button size="lg" className="w-full" disabled={!story} onClick={() => void shareStory()}>
            <InstagramIcon strokeWidth={1.5} className="size-5" /> Compartir en historia
          </Button>

          <div className="grid grid-cols-3 gap-2">
            <Button variant="outline" disabled={!story} onClick={() => story && download(story)}>
              <Download strokeWidth={1.5} /> Imagen
            </Button>
            <Button variant="outline" onClick={() => void copyLink()}>
              <Link2 strokeWidth={1.5} /> Link
            </Button>
            <Button variant="outline" onClick={() => void shareLink(track.title, `/tema/${track.id}`)}>
              <Share2 strokeWidth={1.5} /> Más
            </Button>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
