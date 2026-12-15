"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Disc3, FileAudio, GitBranch, ImagePlus, Loader2, Lock, Palette, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ChoiceWithOther } from "@/components/forms/choice-with-other";
import { CoverMaker } from "@/components/tracks/cover-maker";
import { creditText, CreditsEditor, toCredit } from "@/components/tracks/credits";
import { Field, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createTrack, updateTrack } from "@/lib/actions";
import { RenderBar } from "@/components/mute/render-bar";
import { clearDraft, loadDraft, saveDraft } from "@/lib/drafts";
import { haptic } from "@/lib/haptics";
import { measureLoudness } from "@/lib/loudness";
import { friendlyError, GENRES, MOODS, mergeOptions } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { coverUsedElsewhere, getUsedStylesAndMoods } from "@/lib/queries";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { publicUrl } from "@/lib/supabase";
import type { Credit, CreditRole, Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const MAX_AUDIO = 15 * 1024 * 1024;
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEYS = NOTES.flatMap((n) => [n, `${n}m`]);
const NO_KEY = "ninguna";

function mb(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

type Step = "audio" | "cover" | "save" | null;

const DRAFT_KEY = "tema";
type TrackDraft = {
  title: string;
  bpm: string;
  musicalKey: string | null;
  style: string | null;
  mood: string | null;
  allowDownload: boolean;
  isPrivate: boolean;
  audio: StoredFile | File | null;
  cover: StoredFile | File | null;
};

/*
  En el iPhone, un File guardado en IndexedDB es solo una referencia al archivo que elegiste: después de
  entrar a la cuenta (la página se recarga) Safari ya no deja leerlo y se subía vacío ("No content
  provided"). Por eso el borrador guarda los bytes del archivo, no la referencia.
*/
type StoredFile = { name: string; type: string; data: ArrayBuffer };

async function toStored(f: File | null): Promise<StoredFile | null> {
  if (!f) return null;
  return { name: f.name, type: f.type, data: await f.arrayBuffer() };
}

/** Recupera un archivo del borrador. Si no se puede leer o está vacío, devuelve null. */
async function fromStored(s: StoredFile | File | null): Promise<File | null> {
  if (!s) return null;
  try {
    if (s instanceof Blob) {
      // Borradores viejos (guardaban la referencia): sirven solo si todavía se pueden leer.
      const data = await s.arrayBuffer();
      return data.byteLength ? new File([data], s.name, { type: s.type }) : null;
    }
    return s.data?.byteLength ? new File([s.data], s.name, { type: s.type }) : null;
  } catch {
    return null;
  }
}

const LOST_AUDIO = "El mp3 que habías elegido se perdió al entrar a tu cuenta. Elegilo de nuevo y tocá Publicar.";

/** Formulario para subir un tema nuevo o editar uno propio (en edición no se cambia el mp3). */
export function TrackForm({ track, versionOf, nextVersion = 2 }: { track?: Track; versionOf?: Track; nextVersion?: number }) {
  const router = useRouter();
  const { session, me, requireAccount } = useAccountGate();
  const uid = session?.user.id;
  const editing = !!track;

  const [audio, setAudio] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  // Una versión nueva arranca con los datos del tema original (se pueden cambiar).
  const base = track ?? versionOf;
  const [title, setTitle] = useState(base?.title ?? "");
  const [bpm, setBpm] = useState(base?.bpm ? String(base.bpm) : "");
  const [musicalKey, setMusicalKey] = useState<string | null>(base?.musical_key ?? null);
  const [style, setStyle] = useState<string | null>(base?.style ?? null);
  const [mood, setMood] = useState<string | null>(base?.mood ?? null);
  const [credits, setCredits] = useState<{ role: CreditRole; text: string }[]>(
    (base?.credits ?? []).map((c) => ({ role: c.role, text: creditText(c) })),
  );
  const [versionLabel, setVersionLabel] = useState(versionOf ? `v${nextVersion}` : (track?.version_label ?? ""));
  /** En una versión nueva, si no elegís otra tapa se usa la del original. */
  const [reuseCover, setReuseCover] = useState(!!versionOf?.cover_path);
  const [allowDownload, setAllowDownload] = useState(track?.allow_download ?? false);
  const [isPrivate, setIsPrivate] = useState(track?.is_private ?? false);
  const [makerOpen, setMakerOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>(null);
  /** Avance total de la publicación (0 a 1): tapa 0–8 %, mp3 8–92 %, guardar 92–100 %. */
  const [progress, setProgress] = useState(0);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const loudness = useRef<Promise<number | null> | null>(null);

  const used = useAsync(() => getUsedStylesAndMoods(), []);
  const styleOptions = mergeOptions(GENRES, used.data?.styles ?? []);
  const moodOptions = mergeOptions(MOODS, used.data?.moods ?? []);

  useEffect(() => () => void (coverPreview && URL.revokeObjectURL(coverPreview)), [coverPreview]);

  const currentCover = removeCover
    ? null
    : (coverPreview ?? publicUrl("covers", track?.cover_path ?? (reuseCover ? versionOf?.cover_path : null)));

  function pickAudio(f: File | undefined) {
    if (!f) return;
    if (f.type !== "audio/mpeg" && !/\.mp3$/i.test(f.name)) {
      setErrors((e) => ({ ...e, audio: "Tiene que ser un mp3." }));
      return;
    }
    if (f.size > MAX_AUDIO) {
      setErrors((e) => ({ ...e, audio: `Pesa ${mb(f.size)}: el máximo es 15 MB. Exportalo a 320 kbps o menos.` }));
      return;
    }
    setErrors(({ audio: _, ...rest }) => rest);
    setAudio(f);
    // Se mide el volumen mientras completás el resto (para que suene parejo con los demás temas).
    loudness.current = measureLoudness(f);
    if (!title) setTitle(f.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80));
  }

  function pickCover(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("La portada tiene que ser una imagen.");
    setCoverFile(f);
    setRemoveCover(false);
    setReuseCover(false);
    setCoverPreview(URL.createObjectURL(f));
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!editing && !audio) e.audio = "Elegí el mp3.";
    if (!title.trim()) e.title = "Ponele un título.";
    const n = Number(bpm);
    if (bpm && (!Number.isInteger(n) || n < 40 || n > 250)) e.bpm = "Entre 40 y 250.";
    if (credits.some((c) => c.text.trim() && !toCredit(c.role, c.text))) e.credits = "Revisá los créditos: después de la @ va el usuario.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  // Si cargaste un tema sin cuenta y después entraste, se recupera tal cual lo dejaste.
  useEffect(() => {
    if (editing || versionOf) return;
    let cancelled = false;
    void loadDraft<TrackDraft>(DRAFT_KEY).then(async (d) => {
      if (!d || cancelled) return;
      const [draftAudio, draftCover] = await Promise.all([fromStored(d.audio), fromStored(d.cover)]);
      if (cancelled) return;
      setTitle(d.title);
      setBpm(d.bpm);
      setMusicalKey(d.musicalKey);
      setStyle(d.style);
      setMood(d.mood);
      setAllowDownload(d.allowDownload);
      setIsPrivate(d.isPrivate);
      if (draftAudio) {
        setAudio(draftAudio);
        loudness.current = measureLoudness(draftAudio);
      }
      if (draftCover) {
        setCoverFile(draftCover);
        setCoverPreview(URL.createObjectURL(draftCover));
      }
      if (d.audio && !draftAudio) {
        setErrors((e) => ({ ...e, audio: LOST_AUDIO }));
        toast.error(LOST_AUDIO);
        return;
      }
      toast.success(me ? "Recuperamos el tema que dejaste cargado. Revisalo y tocá Publicar." : "Recuperamos el tema que dejaste cargado.");
    });
    return () => {
      cancelled = true;
    };
    // Solo al abrir el formulario (y cuando ya se sabe si hay cuenta).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing, !!me]);

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!validate()) return;
    // Sin cuenta: lo que cargaste queda guardado en el dispositivo y recién ahí se pide la cuenta.
    if (!uid || !me) {
      if (!editing) {
        let stored: Pick<TrackDraft, "audio" | "cover"> = { audio: null, cover: null };
        try {
          stored = { audio: await toStored(audio), cover: await toStored(coverFile) };
        } catch {
          /* si no se puede leer, se guarda el resto y el mp3 se vuelve a elegir */
        }
        await saveDraft<TrackDraft>(DRAFT_KEY, {
          title,
          bpm,
          musicalKey,
          style,
          mood,
          allowDownload,
          isPrivate,
          ...stored,
        });
      }
      requireAccount("subir", undefined, "/subir");
      return;
    }
    const creditList = credits.map((c) => toCredit(c.role, c.text)).filter((c): c is Credit => !!c);
    const uploaded: { bucket: "audio" | "covers"; path: string }[] = [];
    try {
      let coverPath: string | null | undefined = undefined;
      setProgress(0);
      if (coverFile) {
        setStep("cover");
        const blob = await compressImage(coverFile, 1000);
        coverPath = await uploadOwnFile("covers", uid, blob, {
          ext: "jpg",
          contentType: "image/jpeg",
          onProgress: editing ? undefined : (f) => setProgress(f * 0.08),
        });
        uploaded.push({ bucket: "covers", path: coverPath });
      } else if (removeCover) {
        coverPath = null;
      } else if (versionOf && reuseCover && versionOf.cover_path) {
        coverPath = versionOf.cover_path;
      }

      const fields = {
        title: title.trim(),
        bpm: bpm ? Number(bpm) : null,
        musical_key: musicalKey,
        style: style?.trim() || null,
        mood: mood?.trim() || null,
        allow_download: allowDownload,
        ...(coverPath !== undefined ? { cover_path: coverPath } : {}),
        // Solo se manda si cambió (así anda aunque la base todavía no tenga la columna)
        ...(isPrivate !== (track?.is_private ?? false) ? { is_private: isPrivate } : {}),
        // Créditos: solo si hay o si antes había (así anda aunque la base todavía no tenga la columna)
        ...(creditList.length || track?.credits?.length ? { credits: creditList } : {}),
        ...(editing && track?.version_of && versionLabel.trim() !== (track.version_label ?? "")
          ? { version_label: versionLabel.trim().slice(0, 20) || null }
          : {}),
      };

      if (editing && track) {
        setStep("save");
        await updateTrack(track.id, fields);
        // La tapa vieja se borra salvo que otra versión la siga usando.
        if (coverPath !== undefined && track.cover_path && !(await coverUsedElsewhere(track.cover_path, track.id)))
          await removeOwnFile("covers", track.cover_path, uid);
        toast.success("Cambios guardados.");
        router.replace(`/tema/${track.id}`);
      } else if (audio) {
        setStep("audio");
        // Se lee el archivo antes de subirlo: si quedó vacío o ilegible, se avisa en vez de mandar 0 bytes.
        let bytes: ArrayBuffer | null = null;
        try {
          bytes = await audio.arrayBuffer();
        } catch {
          bytes = null;
        }
        if (!bytes?.byteLength) {
          setAudio(null);
          setErrors((e) => ({ ...e, audio: LOST_AUDIO }));
          throw new Error(LOST_AUDIO);
        }
        // Con el tipo explícito: Storage solo acepta audio/mpeg y toma el tipo del archivo, no la opción.
        const mp3 = new Blob([bytes], { type: "audio/mpeg" });
        const audioPath = await uploadOwnFile("audio", uid, mp3, {
          ext: "mp3",
          contentType: "audio/mpeg",
          onProgress: (f) => setProgress(0.08 + f * 0.84),
        });
        uploaded.push({ bucket: "audio", path: audioPath });
        setStep("save");
        // Si la medición tarda mucho (archivo largo, celu lento), se sube igual sin ella.
        const lufs = await Promise.race([
          loudness.current ?? Promise.resolve(null),
          new Promise<null>((r) => setTimeout(() => r(null), 8000)),
        ]);
        const id = await createTrack({
          ...fields,
          user_id: uid,
          audio_path: audioPath,
          ...(versionOf
            ? { version_of: versionOf.id, version_label: versionLabel.trim().slice(0, 20) || `v${nextVersion}` }
            : {}),
          ...(lufs != null ? { loudness_lufs: lufs } : {}),
        });
        setProgress(1);
        haptic([10, 40, 18]);
        if (!versionOf) await clearDraft(DRAFT_KEY);
        toast.success(versionOf ? "Versión nueva subida. Ya la podés comparar con la anterior." : isPrivate ? "Subido en privado: solo lo escuchás vos." : "¡Tu tema ya está sonando en MUTE!");
        router.replace(`/tema/${id}`);
      }
    } catch (err) {
      // Si algo falló a mitad de camino, se borran los archivos que ya se habían subido.
      for (const f of uploaded) await removeOwnFile(f.bucket, f.path, uid);
      toast.error(err instanceof Error && err.message === LOST_AUDIO ? LOST_AUDIO : friendlyError(err));
      setStep(null);
    }
  }

  const busy = step !== null;
  const stepLabel = { audio: "Subiendo el mp3…", cover: "Subiendo la portada…", save: "Guardando…" } as const;

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
      {versionOf && (
        <div className="flex items-start gap-3 rounded-md border border-primary/40 bg-primary/5 px-4 py-3.5 text-sm">
          <GitBranch className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={1.5} />
          <span>
            Versión nueva de <span className="font-medium">{versionOf.title}</span>. Subí el mp3 nuevo: después las comparás A/B
            en la página del tema.
          </span>
        </div>
      )}
      {/* ---------- MP3 ---------- */}
      {!editing && (
        <Field label="Archivo" error={errors.audio} hint="Solo mp3, hasta 15 MB.">
          <input
            ref={audioInput}
            type="file"
            accept="audio/mpeg,.mp3"
            className="hidden"
            onChange={(e) => {
              pickAudio(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <AnimatePresence mode="wait" initial={false}>
            {audio ? (
              <motion.div
                key="file"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3 rounded-md border border-primary/50 bg-card px-4 py-3"
              >
                <span className="flex size-10 items-center justify-center rounded-sm bg-primary/15 text-primary">
                  <Check className="size-5" strokeWidth={2} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm font-medium">{audio.name}</span>
                  <span className="data text-xs text-muted-foreground">{mb(audio.size)}</span>
                </div>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Cambiar archivo" onClick={() => audioInput.current?.click()}>
                  <RefreshCw strokeWidth={1.5} />
                </Button>
              </motion.div>
            ) : (
              <motion.button
                key="empty"
                type="button"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => audioInput.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  pickAudio(e.dataTransfer.files?.[0]);
                }}
                className={cn(
                  "flex flex-col items-center gap-3 rounded-lg border border-dashed px-5 py-9 text-center transition-colors hover:border-muted-foreground",
                  errors.audio ? "border-destructive/60" : "border-wave",
                )}
              >
                <FileAudio className="size-8 text-primary" strokeWidth={1.25} />
                <span className="font-semibold">Elegí tu mp3</span>
                <span className="text-sm text-muted-foreground">Tocá acá (o arrastralo, si estás en la compu)</span>
              </motion.button>
            )}
          </AnimatePresence>
        </Field>
      )}

      {/* ---------- Portada: subir foto, crearla con íconos o dejarla en gris ---------- */}
      <Field label="Portada" optional hint="Subí una foto, creá una con íconos o dejala en gris.">
        <input
          ref={coverInput}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            pickCover(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <div className="flex items-center gap-4">
          <div className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-elevated">
            {currentCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentCover} alt="Portada elegida" className="size-full object-cover" />
            ) : (
              <Disc3 className="size-10 text-wave" strokeWidth={1} aria-label="Sin portada" />
            )}
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <Button type="button" variant="outline" size="sm" className="justify-start" onClick={() => coverInput.current?.click()}>
              <ImagePlus strokeWidth={1.5} /> Subir foto
            </Button>
            <Button type="button" variant="outline" size="sm" className="justify-start" onClick={() => setMakerOpen(true)}>
              <Palette strokeWidth={1.5} /> Crear portada
            </Button>
            <Button
              type="button"
              variant={currentCover ? "ghost" : "secondary"}
              size="sm"
              className="justify-start"
              aria-pressed={!currentCover}
              onClick={() => {
                setCoverFile(null);
                setCoverPreview(null);
                setRemoveCover(!!track?.cover_path);
                setReuseCover(false);
              }}
            >
              <Disc3 strokeWidth={1.5} /> Sin portada (gris)
            </Button>
          </div>
        </div>
        <CoverMaker
          open={makerOpen}
          onOpenChange={setMakerOpen}
          title={title}
          facts={[style, bpm ? `${bpm} BPM` : null, musicalKey].filter(Boolean).join(" · ")}
          onDone={pickCover}
        />
      </Field>

      <Field label="Título" htmlFor="title" error={errors.title}>
        <Input id="title" maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </Field>

      <div className="grid grid-cols-2 gap-3">
        <Field label="BPM" htmlFor="bpm" optional error={errors.bpm}>
          <Input
            id="bpm"
            inputMode="numeric"
            placeholder="140"
            maxLength={3}
            value={bpm}
            onChange={(e) => setBpm(e.target.value.replace(/\D/g, ""))}
            className={cn(inputClass, "data")}
          />
        </Field>
        <Field label="Tonalidad" optional>
          <Select value={musicalKey ?? NO_KEY} onValueChange={(v) => setMusicalKey(v === NO_KEY ? null : v)}>
            <SelectTrigger className="data h-11 w-full rounded-md bg-card data-[size=default]:h-11 dark:bg-card" aria-label="Tonalidad">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="max-h-72">
              <SelectItem value={NO_KEY}>No sé / ninguna</SelectItem>
              {KEYS.map((k) => (
                <SelectItem key={k} value={k} className="data">
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>

      <Field label="Estilo" optional>
        <ChoiceWithOther label="Estilo" options={styleOptions} value={style} onChange={setStyle} placeholder="Ej.: Guaracha" />
      </Field>

      <Field label="Mood" optional>
        <ChoiceWithOther label="Mood" options={moodOptions} value={mood} onChange={setMood} placeholder="Ej.: Calle" />
      </Field>

      {(versionOf || track?.version_of) && (
        <Field label="Nombre de la versión" htmlFor="version-label" optional hint="Ej.: v2, mezcla nueva, con voz.">
          <Input
            id="version-label"
            maxLength={20}
            value={versionLabel}
            onChange={(e) => setVersionLabel(e.target.value)}
            className={inputClass}
          />
        </Field>
      )}

      <Field label="Créditos" optional error={errors.credits} hint="Quién hizo qué. Con @ enlaza al perfil de MUTE.">
        <CreditsEditor value={credits} onChange={setCredits} />
      </Field>

      <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3.5">
        <span className="flex flex-col gap-0.5">
          <span className="text-sm font-medium">Permitir descarga</span>
          <span className="text-xs text-muted-foreground">Cualquiera va a poder bajar el mp3.</span>
        </span>
        <Switch checked={allowDownload} onCheckedChange={setAllowDownload} aria-label="Permitir descarga" />
      </label>

      <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3.5">
        <span className="flex flex-col gap-0.5">
          <span className="flex items-center gap-1.5 text-sm font-medium">
            <Lock className="size-3.5" strokeWidth={1.5} /> Privado
          </span>
          <span className="text-xs text-muted-foreground">
            Solo lo escuchás vos: no sale en el feed, ni en búsquedas, ni en tu perfil para los demás.
          </span>
        </span>
        <Switch checked={isPrivate} onCheckedChange={setIsPrivate} aria-label="Tema privado" />
      </label>

      {busy && !editing && (
        <RenderBar
          fileName={audio ? `${title.trim() || "tema"} → ${audio.name}` : title.trim() || "tema"}
          stage={step === "cover" ? "Render portada" : step === "audio" ? "Render audio" : "Guardando en MUTE"}
          progress={progress}
        />
      )}

      <Button type="submit" size="lg" disabled={busy}>
        {busy ? (
          <>
            <Loader2 className="animate-spin" /> {stepLabel[step]}
          </>
        ) : editing ? (
          "Guardar cambios"
        ) : versionOf ? (
          "Subir versión"
        ) : isPrivate ? (
          "Subir en privado"
        ) : (
          "Publicar tema"
        )}
      </Button>
    </form>
  );
}
