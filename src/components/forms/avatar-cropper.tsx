"use client";

import { useCallback, useState } from "react";
import Cropper, { type Area } from "react-easy-crop";
import { Minus, Plus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { cropImage } from "@/lib/images";

/** Recorte circular con zoom para la foto de perfil. Devuelve un JPG de 512×512. */
export function AvatarCropper({
  src,
  onCancel,
  onDone,
}: {
  src: string | null;
  onCancel: () => void;
  onDone: (blob: Blob) => void;
}) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [busy, setBusy] = useState(false);

  const onComplete = useCallback((_: Area, px: Area) => setArea(px), []);

  async function confirm() {
    if (!src || !area) return;
    setBusy(true);
    try {
      onDone(await cropImage(src, area, 512));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!src} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-5 rounded-lg border-border bg-card p-5 sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display-expanded text-xl">Acomodá tu foto</DialogTitle>
          <DialogDescription>Arrastrá para moverla y usá el zoom.</DialogDescription>
        </DialogHeader>
        <div className="relative aspect-square w-full overflow-hidden rounded-md bg-background">
          {src && (
            <Cropper
              image={src}
              crop={crop}
              zoom={zoom}
              aspect={1}
              cropShape="round"
              showGrid={false}
              onCropChange={setCrop}
              onZoomChange={setZoom}
              onCropComplete={onComplete}
              style={{ cropAreaStyle: { border: "1px solid #FF4D2D", color: "rgba(18,18,18,0.72)" } }}
            />
          )}
        </div>
        <div className="flex items-center gap-3">
          <Minus className="size-4 text-muted-foreground" strokeWidth={1.5} aria-hidden />
          <Slider
            aria-label="Zoom"
            min={1}
            max={3}
            step={0.01}
            value={[zoom]}
            onValueChange={([z]) => setZoom(z)}
            className="flex-1"
          />
          <Plus className="size-4 text-muted-foreground" strokeWidth={1.5} aria-hidden />
        </div>
        <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2">
          <Button variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button onClick={confirm} disabled={busy || !area}>
            Usar foto
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
