"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, Music2, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ShareTrackSheet } from "@/components/chat/share-track-sheet";
import { ChoiceWithOther } from "@/components/forms/choice-with-other";
import { Field, textareaClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { kindIcon } from "@/components/mute/studio-icons";
import { ChipButton } from "@/components/mute/tag";
import { Cover } from "@/components/tracks/cover";
import { kindLabel } from "@/components/tracks/post-card";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createPost } from "@/lib/actions";
import { friendlyError, GENRES } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { publicUrl } from "@/lib/supabase";
import type { Post, Track } from "@/lib/types";
import { cn } from "@/lib/utils";

const DRAFT_KEY = "mute:borrador-posteo";
const MAX_PHOTOS = 4;

type PostDraft = { kind: Post["kind"]; body: string; style: string | null };
type Photo = { url: string; blob: Blob };

function readPostDraft(): PostDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as PostDraft) : null;
  } catch {
    return null; // borrador roto o sin localStorage: se empieza de cero
  }
}

const LOOKING: Post["kind"][] = ["cantante", "beat", "colab"];

const PLACEHOLDER: Record<Post["kind"], string> = {
  cantante: "Tengo un beat de drill oscuro a 142, busco alguien que le meta voz…",
  beat: "Busco beat de RKT para un tema que ya tengo escrito…",
  colab: "Quiero armar un EP entre varios, sumate si…",
  otro: "Opiná de un tema, contá en qué andás, buscá gente…",
};

export default function PostearPage() {
  const router = useRouter();
  const { ready, me, session, requireAccount } = useAccountGate();
  // Si lo escribiste sin cuenta y después entraste, se recupera tal cual.
  const [draft] = useState(readPostDraft);
  const [kind, setKind] = useState<Post["kind"]>(draft?.kind ?? "otro");
  const [body, setBody] = useState(draft?.body ?? "");
  const [style, setStyle] = useState<string | null>(draft?.style ?? null);
  const [track, setTrack] = useState<Track | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (draft) toast.success("Recuperamos el posteo que dejaste escrito");
  }, [draft]);

  /** Sin cuenta: lo escrito queda guardado y recién ahí se pide la cuenta. */
  function withAccount(action: () => void) {
    if (session && me) return action();
    if (body.trim()) {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind, body, style }));
      } catch {
        /* sin lugar: igual se pide la cuenta */
      }
    }
    requireAccount("postear", undefined, "/postear");
  }

  async function addPhotos(files: File[]) {
    const room = MAX_PHOTOS - photos.length;
    if (files.length > room) toast(`Podés subir hasta ${MAX_PHOTOS} fotos por posteo.`);
    // Se achican acá, antes de subirlas. Las que no se pueden leer se saltean.
    const results = await Promise.allSettled(files.slice(0, room).map((f) => compressImage(f)));
    const ok = results.flatMap((r) => (r.status === "fulfilled" ? [{ blob: r.value, url: URL.createObjectURL(r.value) }] : []));
    if (ok.length < results.length) toast.error("No pudimos leer alguna de las fotos. Probá con JPG o PNG.");
    setPhotos((prev) => [...prev, ...ok].slice(0, MAX_PHOTOS));
  }

  function removePhoto(photo: Photo) {
    URL.revokeObjectURL(photo.url);
    setPhotos((prev) => prev.filter((p) => p !== photo));
  }

  async function publish() {
    if (!session) return;
    const uid = session.user.id;
    setBusy(true);
    const paths: string[] = [];
    try {
      for (const [i, p] of photos.entries())
        paths.push(await uploadOwnFile("covers", uid, p.blob, { ext: "jpg", prefix: `post-${i + 1}-`, contentType: "image/jpeg" }));
      await createPost({
        user_id: uid,
        body: body.trim(),
        kind,
        style: kind === "otro" ? null : style?.trim() || null,
        track_id: track?.id ?? null,
        ...(paths.length ? { images: paths } : {}),
      });
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* no pasa nada */
      }
      // La pantalla puede quedar guardada en memoria: se deja limpia para el próximo posteo.
      photos.forEach((p) => URL.revokeObjectURL(p.url));
      setPhotos([]);
      setBody("");
      setKind("otro");
      setStyle(null);
      setTrack(null);
      toast.success("Listo, ya está en Inicio");
      router.push("/");
    } catch (err) {
      // No se publicó: no se dejan fotos sueltas ocupando lugar.
      await Promise.allSettled(paths.map((p) => removeOwnFile("covers", p, uid)));
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return setError("Escribí algo para publicar.");
    withAccount(() => void publish());
  }

  if (!ready) return <ScreenSkeleton />;

  return (
    <>
      <TopBar back title="Postear" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-gutter pt-6 pb-12">
        <h1 className="sr-only">Postear</h1>
        <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
          <div className="flex flex-col gap-3">
            <Textarea
              id="body"
              aria-label="Tu posteo"
              aria-invalid={!!error}
              maxLength={500}
              placeholder={PLACEHOLDER[kind]}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setError(null);
              }}
              className={cn(textareaClass, "min-h-36")}
            />

            {photos.length > 0 && (
              <ul className="grid grid-cols-4 gap-2" aria-label="Fotos del posteo">
                {photos.map((p, i) => (
                  <li key={p.url} className="relative aspect-square overflow-hidden rounded-sm bg-card">
                    {/* eslint-disable-next-line @next/next/no-img-element -- vista previa local */}
                    <img src={p.url} alt={`Foto ${i + 1}`} className="size-full object-cover" />
                    <button
                      type="button"
                      onClick={() => removePhoto(p)}
                      disabled={busy}
                      aria-label={`Sacar la foto ${i + 1}`}
                      className="absolute top-1 right-1 flex size-8 items-center justify-center rounded-sm bg-background/85 text-foreground hover:bg-background"
                    >
                      <X className="size-4" strokeWidth={1.5} />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {track && (
              <div className="flex items-center gap-3 rounded-md bg-card p-2">
                <Cover id={track.id} title={track.title} src={publicUrl("covers", track.cover_path)} alt="" className="size-12 rounded-sm" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-semibold">{track.title}</span>
                  <span className="truncate text-xs text-muted-foreground">@{track.profile?.username ?? "anónimo"}</span>
                </span>
                <Button type="button" variant="ghost" size="icon" aria-label="Sacar el tema" onClick={() => setTrack(null)}>
                  <X strokeWidth={1.5} />
                </Button>
              </div>
            )}

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                className="bg-elevated text-chip hover:bg-raised"
                disabled={busy || photos.length >= MAX_PHOTOS}
                onClick={() => withAccount(() => fileInput.current?.click())}
              >
                <ImagePlus strokeWidth={1.5} /> Fotos
              </Button>
              <Button
                type="button"
                variant="secondary"
                className="bg-elevated text-chip hover:bg-raised"
                disabled={busy}
                onClick={() => withAccount(() => setPicking(true))}
              >
                <Music2 strokeWidth={1.5} /> Tema
              </Button>
              <span className="data ml-auto text-xs text-muted-foreground">{body.length}/500</span>
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </div>

          <Field label="¿Buscás a alguien?" optional>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Qué buscás">
              {LOOKING.map((k) => {
                const Icon = kindIcon[k];
                return (
                  <ChipButton key={k} active={kind === k} onClick={() => setKind(kind === k ? "otro" : k)}>
                    <Icon className="size-3.5" /> {kindLabel[k]}
                  </ChipButton>
                );
              })}
            </div>
          </Field>

          {kind !== "otro" && (
            <Field label="Estilo" optional>
              <ChoiceWithOther label="Estilo" options={GENRES} value={style} onChange={setStyle} />
            </Field>
          )}

          <Button type="submit" size="lg" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} {busy ? "Publicando…" : "Publicar"}
          </Button>
        </form>

        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const files = [...(e.target.files ?? [])];
            e.target.value = "";
            if (files.length) void addPhotos(files);
          }}
        />
        <ShareTrackSheet
          open={picking}
          onOpenChange={setPicking}
          title="Sumar un tema"
          description="Uno tuyo, o el de otro si querés opinar."
          onlyPublic
          onPick={setTrack}
        />
      </main>
    </>
  );
}
