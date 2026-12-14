"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, FileAudio, ImagePlus, Loader2, RefreshCw, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ChoiceWithOther } from "@/components/forms/choice-with-other";
import { Field, inputClass } from "@/components/forms/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createTrack, updateTrack } from "@/lib/actions";
import { formatPrice, friendlyError, GENRES, MOODS, mergeOptions, PRICE_MIN } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { getUsedStylesAndMoods } from "@/lib/queries";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const MAX_AUDIO = 15 * 1024 * 1024;
const MAX_MASTER = 50 * 1024 * 1024;
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEYS = NOTES.flatMap((n) => [n, `${n}m`]);
const NO_KEY = "ninguna";

function mb(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

type Step = "audio" | "cover" | "master" | "save" | null;
type Kind = "mp3" | "wav";

function isKind(f: File, kind: Kind) {
  return kind === "mp3"
    ? f.type === "audio/mpeg" || /\.mp3$/i.test(f.name)
    : /wav|wave/i.test(f.type) || /\.wav$/i.test(f.name);
}

/** Un formato a la venta (MP3 o WAV): su archivo (bucket privado) y su precio. */
function MasterPicker({
  kind,
  file,
  hasCurrent,
  onPick,
  price,
  onPrice,
}: {
  kind: Kind;
  file: File | null;
  hasCurrent: boolean;
  onPick: (f: File) => void;
  price: string;
  onPrice: (v: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const label = kind.toUpperCase();
  const hasFile = !!file || hasCurrent;
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-card px-4 py-3">
    <div className="flex items-center gap-3">
      <input
        ref={input}
        type="file"
        accept={kind === "mp3" ? "audio/mpeg,.mp3" : "audio/wav,audio/x-wav,.wav"}
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onPick(f);
          e.target.value = "";
        }}
      />
      <span
        className={cn(
          "data flex h-10 w-12 shrink-0 items-center justify-center rounded-sm border text-xs",
          file || hasCurrent ? "border-primary/50 text-primary" : "border-wave text-muted-foreground",
        )}
      >
        {label}
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">
          {file ? file.name : hasCurrent ? `${label} de venta cargado` : `Sin ${label}`}
        </span>
        <span className="data text-xs text-muted-foreground">{file ? mb(file.size) : "Hasta 50 MB"}</span>
      </div>
      <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()}>
        {file || hasCurrent ? "Cambiar" : "Elegir"}
      </Button>
    </div>
      {hasFile && (
        <label className="flex items-center justify-between gap-3 border-t border-border pt-3">
          <span className="text-sm text-muted-foreground">Precio del {label}</span>
          <span className="relative w-32">
            <span className="data pointer-events-none absolute inset-y-0 left-3 flex items-center text-muted-foreground">$</span>
            <Input
              inputMode="numeric"
              placeholder="Sin vender"
              maxLength={7}
              value={price}
              onChange={(e) => onPrice(e.target.value.replace(/\D/g, ""))}
              aria-label={`Precio del ${label} en pesos`}
              className={cn(inputClass, "data h-10 pl-7 text-right")}
            />
          </span>
        </label>
      )}
    </div>
  );
}

/** Formulario para subir un tema nuevo o editar uno propio (en edición no se cambia el mp3). */
export function TrackForm({ track }: { track?: Track }) {
  const router = useRouter();
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const editing = !!track;

  const [audio, setAudio] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [removeCover, setRemoveCover] = useState(false);
  const [title, setTitle] = useState(track?.title ?? "");
  const [bpm, setBpm] = useState(track?.bpm ? String(track.bpm) : "");
  const [musicalKey, setMusicalKey] = useState<string | null>(track?.musical_key ?? null);
  const [style, setStyle] = useState<string | null>(track?.style ?? null);
  const [mood, setMood] = useState<string | null>(track?.mood ?? null);
  const [allowDownload, setAllowDownload] = useState(track?.allow_download ?? false);
  const [paid, setPaid] = useState(track?.price_ars != null);
  const [priceMp3, setPriceMp3] = useState(track?.price_mp3_ars ? String(track.price_mp3_ars) : "");
  const [priceWav, setPriceWav] = useState(track?.price_wav_ars ? String(track.price_wav_ars) : "");
  const [masterMp3, setMasterMp3] = useState<File | null>(null);
  const [masterWav, setMasterWav] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);

  const used = useAsync(() => getUsedStylesAndMoods(), []);
  const styleOptions = mergeOptions(GENRES, used.data?.styles ?? []);
  const moodOptions = mergeOptions(MOODS, used.data?.moods ?? []);

  useEffect(() => () => void (coverPreview && URL.revokeObjectURL(coverPreview)), [coverPreview]);

  const currentCover = removeCover ? null : (coverPreview ?? publicUrl("covers", track?.cover_path));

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
    if (!title) setTitle(f.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80));
  }

  function pickCover(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("La portada tiene que ser una imagen.");
    setCoverFile(f);
    setRemoveCover(false);
    setCoverPreview(URL.createObjectURL(f));
  }

  function pickMaster(kind: Kind, f: File) {
    if (!isKind(f, kind)) {
      setErrors((e) => ({ ...e, masters: `Ese archivo no es un ${kind.toUpperCase()}.` }));
      return;
    }
    if (f.size > MAX_MASTER) {
      setErrors((e) => ({ ...e, masters: `Pesa ${mb(f.size)}: el máximo es 50 MB.` }));
      return;
    }
    setErrors(({ masters: _, ...rest }) => rest);
    if (kind === "mp3") setMasterMp3(f);
    else setMasterWav(f);
  }

  function validate() {
    const e: Record<string, string> = {};
    if (!editing && !audio) e.audio = "Elegí el mp3.";
    if (paid) {
      const formats = [
        { label: "MP3", price: priceMp3, file: masterMp3 || track?.master_mp3_path },
        { label: "WAV", price: priceWav, file: masterWav || track?.master_wav_path },
      ];
      const forSale = formats.filter((f) => f.file && f.price);
      if (!formats.some((f) => f.file)) e.masters = "Subí el MP3 o el WAV que se lleva el comprador.";
      else if (forSale.length === 0) e.masters = "Ponele precio al menos a un formato.";
      else {
        const low = forSale.find((f) => Number(f.price) < PRICE_MIN);
        if (low) e.masters = `El precio mínimo del ${low.label} es ${formatPrice(PRICE_MIN)}.`;
        const noPrice = formats.find((f) => f.file && !f.price && (f.label === "MP3" ? masterMp3 : masterWav));
        if (!low && noPrice) e.masters = `Le falta el precio al ${noPrice.label} que subiste.`;
      }
    }
    if (!title.trim()) e.title = "Ponele un título.";
    const n = Number(bpm);
    if (bpm && (!Number.isInteger(n) || n < 40 || n > 250)) e.bpm = "Entre 40 y 250.";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (!uid || !validate()) return;
    const uploaded: { bucket: "audio" | "covers" | "masters"; path: string }[] = [];
    try {
      let coverPath: string | null | undefined = undefined;
      if (coverFile) {
        setStep("cover");
        const blob = await compressImage(coverFile, 1000);
        coverPath = await uploadOwnFile("covers", uid, blob, { ext: "jpg", contentType: "image/jpeg" });
        uploaded.push({ bucket: "covers", path: coverPath });
      } else if (removeCover) {
        coverPath = null;
      }

      // Archivos de venta: van al bucket privado "masters".
      const masters: { master_mp3_path?: string; master_wav_path?: string } = {};
      if (paid && (masterMp3 || masterWav)) {
        setStep("master");
        if (masterMp3) {
          masters.master_mp3_path = await uploadOwnFile("masters", uid, masterMp3, { ext: "mp3", prefix: "venta-", contentType: "audio/mpeg" });
          uploaded.push({ bucket: "masters", path: masters.master_mp3_path });
        }
        if (masterWav) {
          masters.master_wav_path = await uploadOwnFile("masters", uid, masterWav, { ext: "wav", prefix: "venta-", contentType: "audio/wav" });
          uploaded.push({ bucket: "masters", path: masters.master_wav_path });
        }
      }

      const fields = {
        title: title.trim(),
        bpm: bpm ? Number(bpm) : null,
        musical_key: musicalKey,
        style: style?.trim() || null,
        mood: mood?.trim() || null,
        // Un beat pago nunca deja bajar el mp3 público: se descarga el archivo de venta al comprarlo.
        allow_download: paid ? false : allowDownload,
        // Cada formato se vende solo si tiene archivo y precio. price_ars ("desde") lo calcula la base.
        price_mp3_ars: paid && priceMp3 && (masterMp3 || track?.master_mp3_path) ? Number(priceMp3) : null,
        price_wav_ars: paid && priceWav && (masterWav || track?.master_wav_path) ? Number(priceWav) : null,
        ...masters,
        ...(coverPath !== undefined ? { cover_path: coverPath } : {}),
      };

      if (editing && track) {
        setStep("save");
        await updateTrack(track.id, fields);
        if (coverPath !== undefined && track.cover_path) await removeOwnFile("covers", track.cover_path, uid);
        if (masters.master_mp3_path && track.master_mp3_path) await removeOwnFile("masters", track.master_mp3_path, uid);
        if (masters.master_wav_path && track.master_wav_path) await removeOwnFile("masters", track.master_wav_path, uid);
        toast.success("Cambios guardados.");
        router.replace(`/tema/${track.id}`);
      } else if (audio) {
        setStep("audio");
        const audioPath = await uploadOwnFile("audio", uid, audio, { ext: "mp3", contentType: "audio/mpeg" });
        uploaded.push({ bucket: "audio", path: audioPath });
        setStep("save");
        const id = await createTrack({ ...fields, user_id: uid, audio_path: audioPath });
        toast.success("¡Tu tema ya está sonando en MUTE!");
        router.replace(`/tema/${id}`);
      }
    } catch (err) {
      // Si algo falló a mitad de camino, se borran los archivos que ya se habían subido.
      for (const f of uploaded) await removeOwnFile(f.bucket, f.path, uid);
      toast.error(friendlyError(err));
      setStep(null);
    }
  }

  const busy = step !== null;
  const stepLabel = {
    audio: "Subiendo el mp3…",
    cover: "Subiendo la portada…",
    master: "Subiendo los archivos de venta…",
    save: "Guardando…",
  } as const;

  return (
    <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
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

      {/* ---------- Portada ---------- */}
      <Field label="Portada" optional hint="Cuadrada queda mejor. La achicamos antes de subirla.">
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
          <button
            type="button"
            onClick={() => coverInput.current?.click()}
            className="relative flex size-28 shrink-0 items-center justify-center overflow-hidden rounded-md border border-border bg-elevated transition-colors hover:border-wave"
            aria-label={currentCover ? "Cambiar portada" : "Elegir portada"}
          >
            {currentCover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={currentCover} alt="" className="size-full object-cover" />
            ) : (
              <ImagePlus className="size-6 text-muted-foreground" strokeWidth={1.25} />
            )}
          </button>
          <div className="flex flex-col items-start gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => coverInput.current?.click()}>
              {currentCover ? "Cambiar" : "Elegir imagen"}
            </Button>
            {currentCover && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setCoverFile(null);
                  setCoverPreview(null);
                  setRemoveCover(!!track?.cover_path);
                }}
              >
                <X strokeWidth={1.5} /> Sacar
              </Button>
            )}
          </div>
        </div>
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

      {/* ---------- Free o pago ---------- */}
      <Field
        label="Venta"
        hint={
          paid
            ? "Se puede escuchar igual. El MP3 o WAV de venta solo lo baja quien lo compra."
            : "Se escucha gratis. Vos elegís si se puede descargar."
        }
      >
        <div role="radiogroup" aria-label="Venta" className="grid grid-cols-2 gap-2">
          {([
            [false, "Free"],
            [true, "Pago"],
          ] as const).map(([value, label]) => (
            <button
              key={label}
              type="button"
              role="radio"
              aria-checked={paid === value}
              onClick={() => setPaid(value)}
              className={cn(
                "h-11 rounded-md border text-sm font-medium transition-colors",
                paid === value ? "border-chip bg-chip text-background" : "border-border bg-card text-chip hover:border-wave",
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </Field>

      {paid ? (
        <>
          <Field
            label="Archivos y precios"
            error={errors.masters}
            hint={`Lo que se lleva el comprador, cada uno con su precio en pesos (desde ${formatPrice(PRICE_MIN)}). Quedan guardados en privado.`}
          >
            <div className="flex flex-col gap-2">
              <MasterPicker
                kind="mp3"
                file={masterMp3}
                hasCurrent={!!track?.master_mp3_path}
                onPick={(f) => pickMaster("mp3", f)}
                price={priceMp3}
                onPrice={setPriceMp3}
              />
              <MasterPicker
                kind="wav"
                file={masterWav}
                hasCurrent={!!track?.master_wav_path}
                onPick={(f) => pickMaster("wav", f)}
                price={priceWav}
                onPrice={setPriceWav}
              />
            </div>
          </Field>

          <p className="rounded-md border border-border bg-card px-4 py-3 text-sm text-muted-foreground">
            Tip: subí el mp3 para escuchar con tu tag de voz. Los cobros con Mercado Pago se activan en la próxima
            actualización; mientras tanto el beat se ve con su precio.
          </p>
        </>
      ) : (
        <label className="flex items-center justify-between gap-4 rounded-md border border-border bg-card px-4 py-3.5">
          <span className="flex flex-col gap-0.5">
            <span className="text-sm font-medium">Permitir descarga</span>
            <span className="text-xs text-muted-foreground">Cualquiera va a poder bajar el mp3.</span>
          </span>
          <Switch checked={allowDownload} onCheckedChange={setAllowDownload} aria-label="Permitir descarga" />
        </label>
      )}

      <Button type="submit" size="lg" disabled={busy}>
        {busy ? (
          <>
            <Loader2 className="animate-spin" /> {stepLabel[step]}
          </>
        ) : editing ? (
          "Guardar cambios"
        ) : (
          "Publicar tema"
        )}
      </Button>
    </form>
  );
}
