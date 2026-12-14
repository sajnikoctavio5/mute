"use client";

import { useEffect, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { PlaylistCover } from "@/components/playlists/playlist-cover";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  createPlaylist,
  updatePlaylist,
  type PlaylistInput,
} from "@/lib/actions";
import { friendlyError } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import type { Playlist } from "@/lib/types";

/**
 * Hoja para crear o editar una playlist: nombre, descripción, tapa propia (o mosaico automático)
 * y si es pública o privada.
 */
export function PlaylistForm({
  open,
  onOpenChange,
  uid,
  playlist,
  covers,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  uid: string;
  /** Si viene, se edita; si no, se crea una nueva. */
  playlist?: Playlist | null;
  covers?: (string | null)[];
  onSaved: (id: string) => void;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dropCover, setDropCover] = useState(false);
  const [busy, setBusy] = useState(false);

  // Al abrir, carga lo que ya tiene (o deja todo vacío para una nueva)
  useEffect(() => {
    if (!open) return;
    /* eslint-disable react-hooks/set-state-in-effect -- reinicia el formulario cada vez que se abre */
    setName(playlist?.name ?? "");
    setDescription(playlist?.description ?? "");
    setIsPublic(playlist?.is_public ?? true);
    setFile(null);
    setPreview(null);
    setDropCover(false);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, [open, playlist]);

  useEffect(
    () => () => void (preview && URL.revokeObjectURL(preview)),
    [preview],
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    try {
      let cover_path = dropCover ? null : (playlist?.cover_path ?? null);
      if (file) {
        const blob = await compressImage(file, 1000);
        cover_path = await uploadOwnFile("covers", uid, blob, {
          ext: "jpg",
          prefix: "playlist-",
          contentType: "image/jpeg",
        });
      }
      const data: PlaylistInput = {
        name: name.trim(),
        description: description.trim() || null,
        cover_path,
        is_public: isPublic,
      };
      let id = playlist?.id;
      if (id) {
        await updatePlaylist(id, data);
        // La tapa vieja ya no se usa: se borra (limpieza, si falla no pasa nada)
        if (playlist?.cover_path && playlist.cover_path !== cover_path)
          await removeOwnFile("covers", playlist.cover_path, uid);
      } else {
        id = await createPlaylist(uid, data);
      }
      toast.success(playlist ? "Playlist actualizada." : "Playlist creada.");
      onSaved(id);
      onOpenChange(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  const shown = preview
    ? { name, cover_path: preview }
    : {
        name: name || "Nueva playlist",
        cover_path: dropCover ? null : (playlist?.cover_path ?? null),
      };

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-h-[92dvh] max-w-lg">
        <DrawerHeader className="items-start gap-2 px-gutter pt-6 text-left">
          <DrawerTitle className="font-display-expanded text-left text-2xl">
            {playlist ? "Editar playlist" : "Nueva playlist"}
          </DrawerTitle>
          <DrawerDescription className="text-left">
            Juntá beats por estilo, por proyecto o por lo que quieras.
          </DrawerDescription>
        </DrawerHeader>
        <form
          onSubmit={submit}
          className="flex flex-col gap-5 overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]"
        >
          <div className="flex items-end gap-4">
            <PlaylistCover playlist={shown} covers={covers} className="w-28" />
            <div className="flex flex-col gap-2">
              <Button type="button" variant="outline" size="sm" asChild>
                <label className="cursor-pointer">
                  <ImagePlus strokeWidth={1.5} />{" "}
                  {shown.cover_path ? "Cambiar tapa" : "Subir tapa"}
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 12 * 1024 * 1024)
                        return toast.error("La imagen es muy pesada.");
                      setFile(f);
                      setDropCover(false);
                      setPreview(URL.createObjectURL(f));
                    }}
                  />
                </label>
              </Button>
              {shown.cover_path && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setFile(null);
                    setPreview(null);
                    setDropCover(true);
                  }}
                >
                  <Trash2 strokeWidth={1.5} /> Usar mosaico
                </Button>
              )}
              <span className="text-xs text-muted-foreground">
                Sin foto, se arma sola con las tapas de los temas.
              </span>
            </div>
          </div>

          <Field label="Nombre" htmlFor="pl-name">
            <Input
              id="pl-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={60}
              placeholder="Trap para el EP, Drill de noche…"
              className={inputClass}
              autoFocus={!playlist}
              required
            />
          </Field>
          <Field label="Descripción" htmlFor="pl-desc" optional>
            <Textarea
              id="pl-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={300}
              placeholder="De qué va esta lista"
              className={textareaClass}
            />
          </Field>
          <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3">
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">
                {isPublic ? "Pública" : "Privada"}
              </span>
              <span className="text-xs text-muted-foreground">
                {isPublic
                  ? "Cualquiera con el link la puede ver."
                  : "Solo la ves vos."}
              </span>
            </span>
            <Switch
              checked={isPublic}
              onCheckedChange={setIsPublic}
              aria-label="Playlist pública"
            />
          </label>
          <Button type="submit" size="lg" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="animate-spin" />}{" "}
            {playlist ? "Guardar cambios" : "Crear playlist"}
          </Button>
        </form>
      </DrawerContent>
    </Drawer>
  );
}
