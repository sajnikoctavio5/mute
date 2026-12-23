"use client";

import { useState } from "react";
import { Check, Loader2, Plus } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { Field, inputClass } from "@/components/forms/field";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { Cover } from "@/components/tracks/cover";
import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { friendlyError } from "@/lib/format";
import {
  deleteHighlight,
  getHighlights,
  isLive,
  saveHighlight,
  storyCoverUrl,
  storyTitle,
  type Highlight,
  type Story,
} from "@/lib/stories";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const NAME_MAX = 20;

/** Desde el visor: sumar esta historia a una destacada (o sacarla), o crear una nueva con ella. */
export function AddToHighlightSheet({
  story,
  open,
  onOpenChange,
  onChanged,
}: {
  story: Story;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChanged?: () => void;
}) {
  const { me } = useAccountGate();
  const uid = me?.id;
  // Con [story] alcanza para saber en cuáles está; el resto de cada destacada no hace falta acá.
  const list = useAsync(() => (open && uid ? getHighlights(uid, [story]) : Promise.resolve([])), [open, uid, story.id]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, h: Parameters<typeof saveHighlight>[1], done: string) {
    if (!uid || busy) return;
    setBusy(key);
    try {
      await saveHighlight(uid, h);
      toast.success(done);
      setName("");
      onChanged?.();
      onOpenChange(false);
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="gap-1 px-gutter pt-5">
          <DrawerTitle className="text-left text-xl">Dejarla en tu perfil</DrawerTitle>
          <DrawerDescription className="text-left">Lo que está en una destacada no se borra a las 24 horas.</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 overflow-y-auto px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {!!list.data?.length && (
            <ul className="flex flex-col">
              {list.data.map((h) => {
                const inside = h.stories.length > 0;
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      disabled={!!busy}
                      aria-pressed={inside}
                      className="flex h-12 w-full items-center justify-between gap-3 rounded-md px-3 text-left text-base transition-colors hover:bg-elevated"
                      onClick={() =>
                        void run(
                          h.id,
                          { id: h.id, name: h.name, storyIds: inside ? [] : [story.id], before: inside ? [story.id] : [] },
                          inside ? `Salió de ${h.name}` : `Quedó en ${h.name}`,
                        )
                      }
                    >
                      <span className="truncate">{h.name}</span>
                      {busy === h.id ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : inside ? (
                        <Check className="size-5" strokeWidth={2} />
                      ) : (
                        <Plus className="size-5 text-muted-foreground" strokeWidth={1.5} />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form
            className="flex items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              const n = name.trim();
              if (n) void run("new", { name: n, storyIds: [story.id], before: [] }, `Quedó en ${n}`);
            }}
          >
            <Field label="Nueva destacada" htmlFor="hl-new" className="flex-1">
              <Input
                id="hl-new"
                value={name}
                maxLength={NAME_MAX}
                onChange={(e) => setName(e.target.value)}
                placeholder="Adelantos"
                className={inputClass}
              />
            </Field>
            <Button type="submit" disabled={!name.trim() || !!busy}>
              {busy === "new" && <Loader2 className="animate-spin" />} Crear
            </Button>
          </form>
        </div>
      </DrawerContent>
    </Drawer>
  );
}

/** Desde el perfil: crear una destacada eligiendo de todas tus historias, o editar una. */
export function HighlightEditor({
  highlight,
  stories,
  onClose,
  onSaved,
}: {
  /** null = nueva. */
  highlight: Highlight | null;
  stories: Story[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const { me } = useAccountGate();
  const before = highlight?.stories.map((s) => s.id) ?? [];
  const [name, setName] = useState(highlight?.name ?? "");
  const [picked, setPicked] = useState<string[]>(before);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);

  async function save() {
    if (!me || !name.trim() || !picked.length) return;
    setBusy(true);
    try {
      await saveHighlight(me.id, { id: highlight?.id, name: name.trim(), storyIds: picked, before });
      onSaved();
      onClose();
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }

  async function remove() {
    if (!highlight) return;
    try {
      await deleteHighlight(highlight.id);
      onSaved();
      onClose();
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  return (
    <Drawer open onOpenChange={(o) => !o && !busy && onClose()}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="gap-1 px-gutter pt-5">
          <DrawerTitle className="text-left text-xl">{highlight ? "Editar destacada" : "Nueva destacada"}</DrawerTitle>
          <DrawerDescription className="text-left">
            Quedan en tu perfil para siempre. Podés usar historias que ya vencieron: solo vos ves tu archivo.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-gutter py-1">
          <Field label="Nombre" htmlFor="hl-name">
            <Input id="hl-name" value={name} maxLength={NAME_MAX} onChange={(e) => setName(e.target.value)} placeholder="Adelantos" className={inputClass} />
          </Field>
          <div className="grid grid-cols-3 gap-2" role="group" aria-label="Historias">
            {[...stories].reverse().map((s) => {
              const on = picked.includes(s.id);
              return (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setPicked((p) => (on ? p.filter((x) => x !== s.id) : [...p, s.id]))}
                  className="flex min-w-0 flex-col gap-1 text-left"
                >
                  <span className={cn("relative block w-full rounded-md", on && "outline-2 outline-offset-2 outline-chip")}>
                    <Cover id={s.track_id ?? s.id} title={storyTitle(s)} src={storyCoverUrl(s)} alt="" className="w-full" />
                    {on && (
                      <span className="absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-chip text-background">
                        <Check className="size-4" strokeWidth={2.5} />
                      </span>
                    )}
                  </span>
                  <span className="mt-1 truncate text-xs font-medium">{storyTitle(s)}</span>
                  <span className="truncate text-xs text-muted-foreground">
                    {isLive(s) ? "Ahora" : new Date(s.created_at).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="flex gap-2 px-gutter pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {highlight && (
            <Button variant="destructive" disabled={busy} onClick={() => setConfirm(true)}>
              Borrar
            </Button>
          )}
          <Button className="flex-1" disabled={busy || !name.trim() || !picked.length} onClick={() => void save()}>
            {busy && <Loader2 className="animate-spin" />} {highlight ? "Guardar" : "Crear destacada"}
          </Button>
        </div>
        <ConfirmDialog
          open={confirm}
          onOpenChange={setConfirm}
          destructive
          title={`¿Borrar ${highlight?.name ?? ""}?`}
          description="Sale de tu perfil. Las historias que tenía te quedan en el archivo."
          confirmLabel="Borrar"
          onConfirm={remove}
        />
      </DrawerContent>
    </Drawer>
  );
}
