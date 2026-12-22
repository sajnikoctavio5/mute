"use client";

import Link from "next/link";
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
import { ChipButton } from "@/components/mute/tag";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { createTrack, updateTrack } from "@/lib/actions";
import { RenderBar } from "@/components/mute/render-bar";
import { clearDraft, loadDraft, saveDraft } from "@/lib/drafts";
import { haptic } from "@/lib/haptics";
import { detectKeyAndBpm } from "@/lib/key-bpm";
import { measureLoudness } from "@/lib/loudness";
import { formatPrice, friendlyError, GENRES, MOODS, mergeOptions, PRICE_MIN, TRACK_KINDS } from "@/lib/format";
import { suggestTags } from "@/lib/ia";
import { compressImage } from "@/lib/images";
import { coverUsedElsewhere, getUsedStylesAndMoods } from "@/lib/queries";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { isTikTokShortLink, parseVideoUrl, VIDEO_PROVIDER_LABEL, videoUrlError } from "@/lib/video";
import { publicUrl } from "@/lib/supabase";
import type { Credit, CreditRole, Track, TrackKind } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const MAX_AUDIO = 15 * 1024 * 1024;
const MAX_MASTER = 50 * 1024 * 1024;
const NOTES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const KEYS = NOTES.flatMap((n) => [n, `${n}m`]);
const NO_KEY = "ninguna";
const AUTO_KEY = "auto";

function mb(bytes: number) {
  return `${(bytes / 1024 / 1024).toLocaleString("es-AR", { maximumFractionDigits: 1 })} MB`;
}

type Step = "detect" | "audio" | "cover" | "master" | "save" | null;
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

const DRAFT_KEY = "tema";
type TrackDraft = {
  title: string;
  bpm: string;
  musicalKey: string | null;
  kind?: TrackKind;
  style: string | null;
  mood: string | null;
  videoUrl?: string;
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
  // Autodetectar BPM y tonalidad: arranca prendido al subir un tema nuevo (si no viene un dato cargado).
  const [bpmAuto, setBpmAuto] = useState(!editing && !base?.bpm);
  const [keyAuto, setKeyAuto] = useState(!editing && !base?.musical_key);
  const [kind, setKind] = useState<TrackKind>(base?.kind ?? "beat");
  const [style, setStyle] = useState<string | null>(base?.style ?? null);
  const [mood, setMood] = useState<string | null>(base?.mood ?? null);
  // Link al videoclip (YouTube, TikTok o Instagram). Una versión nueva no lo hereda.
  const [videoUrl, setVideoUrl] = useState(track?.video_url ?? "");
  const [credits, setCredits] = useState<{ role: CreditRole; text: string }[]>(
    (base?.credits ?? []).map((c) => ({ role: c.role, text: creditText(c) })),
  );
  const [versionLabel, setVersionLabel] = useState(versionOf ? `v${nextVersion}` : (track?.version_label ?? ""));
  /** En una versión nueva, si no elegís otra tapa se usa la del original. */
  const [reuseCover, setReuseCover] = useState(!!versionOf?.cover_path);
  const [allowDownload, setAllowDownload] = useState(track?.allow_download ?? false);
  const [paid, setPaid] = useState(track?.price_ars != null);
  const [priceMp3, setPriceMp3] = useState(track?.price_mp3_ars ? String(track.price_mp3_ars) : "");
  const [priceWav, setPriceWav] = useState(track?.price_wav_ars ? String(track.price_wav_ars) : "");
  const [masterMp3, setMasterMp3] = useState<File | null>(null);
  const [masterWav, setMasterWav] = useState<File | null>(null);
  const [isPrivate, setIsPrivate] = useState(track?.is_private ?? false);
  const [makerOpen, setMakerOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>(null);
  /** Avance total de la publicación (0 a 1): tapa 0–8 %, mp3 8–92 %, guardar 92–100 %. */
  const [progress, setProgress] = useState(0);
  const audioInput = useRef<HTMLInputElement>(null);
  const coverInput = useRef<HTMLInputElement>(null);
  const loudness = useRef<Promise<number | null> | null>(null);

  /* ---------- Estilo y mood sugeridos por la IA (al elegir el mp3, si hay sesión) ---------- */
  const [aiTags, setAiTags] = useState<{ busy: boolean; got: string | null }>({ busy: false, got: null });
  const tagsRef = useRef({ style, mood });
  useEffect(() => {
    tagsRef.current = { style, mood };
  }, [style, mood]);
  async function runSuggest(f: File, name: string, force = false) {
    setAiTags({ busy: true, got: null });
    try {
      const s = await suggestTags(f, name, bpm);
      // Si mientras tanto elegiste algo a mano, se respeta lo tuyo.
      if (s.style && (force || !tagsRef.current.style)) setStyle(s.style);
      if (s.mood && (force || !tagsRef.current.mood)) setMood(s.mood);
      setAiTags({ busy: false, got: [s.style, s.mood].filter(Boolean).join(" · ") || null });
    } catch (err) {
      setAiTags({ busy: false, got: null });
      toast.error(err instanceof Error ? err.message : "La IA no respondió.");
    }
  }

  /* ---------- Autodetectar BPM y tonalidad (en el navegador, el mp3 no sale del celu) ---------- */
  type Detected = { bpm: number | null; key: string | null };
  const [detect, setDetect] = useState<{ busy: boolean; got: Detected | null }>({ busy: false, got: null });
  const detectJob = useRef<{ src: Blob | string; p: Promise<Detected> } | null>(null);
  const autoRef = useRef({ bpmAuto, keyAuto });
  useEffect(() => {
    autoRef.current = { bpmAuto, keyAuto };
  }, [bpmAuto, keyAuto]);
  /** De dónde se escucha: el mp3 elegido o, al editar, el que ya está subido. */
  const audioSource: Blob | string | null =
    audio ?? (editing && track?.audio_path ? publicUrl("audio", track.audio_path) : null);

  function runDetect(src: Blob | string) {
    if (detectJob.current?.src === src) return detectJob.current.p;
    setDetect({ busy: true, got: null });
    const p = detectKeyAndBpm(src).then((r) => {
      if (detectJob.current?.p !== p) return r; // ya se eligió otro archivo
      setDetect({ busy: false, got: r });
      if (autoRef.current.bpmAuto) setBpm(r.bpm ? String(r.bpm) : "");
      if (autoRef.current.keyAuto) setMusicalKey(r.key);
      return r;
    });
    detectJob.current = { src, p };
    return p;
  }

  function autoOn(which: "bpm" | "key") {
    if (which === "bpm") setBpmAuto(true);
    else setKeyAuto(true);
    if (!audioSource) {
      if (which === "bpm") setBpm("");
      else setMusicalKey(null);
      return;
    }
    void runDetect(audioSource).then((r) => {
      if (which === "bpm") setBpm(r.bpm ? String(r.bpm) : "");
      else setMusicalKey(r.key);
    });
  }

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
    const name = title || f.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80);
    if (!title) setTitle(name);
    if (session && !style && !mood) void runSuggest(f, name);
    if (autoRef.current.bpmAuto || autoRef.current.keyAuto) void runDetect(f);
  }

  function pickCover(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) return toast.error("La portada tiene que ser una imagen");
    setCoverFile(f);
    setRemoveCover(false);
    setReuseCover(false);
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
    const videoError = videoUrlError(videoUrl);
    if (videoError) e.video = videoError;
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
      if (d.bpm) setBpmAuto(false);
      if (d.musicalKey) setKeyAuto(false);
      if (d.kind) setKind(d.kind);
      setStyle(d.style);
      setMood(d.mood);
      if (d.videoUrl) setVideoUrl(d.videoUrl);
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
      toast.success(me ? "Recuperamos el tema que dejaste cargado. Revisalo y tocá Publicar." : "Recuperamos el tema que dejaste cargado");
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
          kind,
          style,
          mood,
          videoUrl,
          allowDownload,
          isPrivate,
          ...stored,
        });
      }
      requireAccount("subir", undefined, "/subir");
      return;
    }
    const creditList = credits.map((c) => toCredit(c.role, c.text)).filter((c): c is Credit => !!c);
    // Videoclip: se guarda el link limpio. Los links cortos de TikTok (los del celu) se resuelven primero.
    let finalVideo: string | null = null;
    if (videoUrl.trim()) {
      let link = videoUrl.trim();
      if (isTikTokShortLink(link)) {
        try {
          link = await resolveTikTok(link);
        } catch (err) {
          setErrors((e) => ({ ...e, video: (err as Error).message }));
          toast.error((err as Error).message);
          return;
        }
      }
      finalVideo = parseVideoUrl(link)?.watchUrl ?? null;
      if (!finalVideo) {
        setErrors((e) => ({ ...e, video: "No encontré el video en ese link." }));
        return;
      }
    }
    // Autodetectar: si todavía está escuchando el tema, se espera (así se sube con el BPM y el tono detectados).
    let finalBpm = bpm;
    let finalKey = musicalKey;
    if ((bpmAuto || keyAuto) && audioSource) {
      setStep("detect");
      const r = await runDetect(audioSource);
      if (bpmAuto) finalBpm = r.bpm ? String(r.bpm) : "";
      if (keyAuto) finalKey = r.key;
    }
    const uploaded: { bucket: "audio" | "covers" | "masters"; path: string }[] = [];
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
        bpm: finalBpm ? Number(finalBpm) : null,
        musical_key: finalKey,
        style: style?.trim() || null,
        mood: mood?.trim() || null,
        // Un beat pago nunca deja bajar el mp3 público: se descarga el archivo de venta al comprarlo.
        allow_download: paid ? false : allowDownload,
        // Cada formato se vende solo si tiene archivo y precio. price_ars ("desde") lo calcula la base.
        price_mp3_ars: paid && priceMp3 && (masterMp3 || track?.master_mp3_path) ? Number(priceMp3) : null,
        price_wav_ars: paid && priceWav && (masterWav || track?.master_wav_path) ? Number(priceWav) : null,
        ...masters,
        ...(coverPath !== undefined ? { cover_path: coverPath } : {}),
        // Solo se manda si cambió (así anda aunque la base todavía no tenga la columna)
        ...(isPrivate !== (track?.is_private ?? false) ? { is_private: isPrivate } : {}),
        // Tipo: solo si no es el de siempre (beat) o si cambió, así subir un beat anda aunque la base no tenga la columna
        ...(kind !== (track?.kind ?? "beat") ? { kind } : {}),
        // Videoclip: solo si hay o si cambió (así anda aunque la base todavía no tenga la columna)
        ...(finalVideo !== (track?.video_url ?? null) ? { video_url: finalVideo } : {}),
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
        if (masters.master_mp3_path && track.master_mp3_path) await removeOwnFile("masters", track.master_mp3_path, uid);
        if (masters.master_wav_path && track.master_wav_path) await removeOwnFile("masters", track.master_wav_path, uid);
        toast.success("Cambios guardados");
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
        toast.success(versionOf ? "Versión nueva subida. Ya la podés comparar con la anterior." : isPrivate ? "Subido en privado: solo lo escuchás vos" : "Tu tema ya está sonando en MUTE");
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
  const stepLabel = {
    detect: "Detectando BPM y tono…",
    audio: "Subiendo el mp3…",
    cover: "Subiendo la portada…",
    master: "Subiendo los archivos de venta…",
    save: "Guardando…",
  } as const;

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

      <div className="flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-3">
          <Field label="BPM" htmlFor="bpm" optional error={errors.bpm}>
            <div className="relative">
              <Input
                id="bpm"
                inputMode="numeric"
                placeholder={bpmAuto ? (detect.busy ? "…" : "Auto") : "140"}
                maxLength={3}
                value={bpm}
                onChange={(e) => {
                  setBpm(e.target.value.replace(/\D/g, ""));
                  setBpmAuto(false);
                }}
                className={cn(inputClass, "data pr-[4.5rem]")}
              />
              <button
                type="button"
                aria-pressed={bpmAuto}
                aria-label="Autodetectar BPM"
                onClick={() => (bpmAuto ? (setBpmAuto(false), setBpm("")) : autoOn("bpm"))}
                className={cn(
                  "panel-label absolute inset-y-1.5 right-1.5 flex items-center gap-1.5 rounded-sm border px-2 transition-colors",
                  bpmAuto ? "border-primary/60 text-foreground" : "border-wave text-muted-foreground hover:text-foreground",
                )}
              >
                <span aria-hidden className={cn("size-1.5 rounded-[1px]", bpmAuto ? "bg-primary" : "bg-wave")} />
                Auto
              </button>
            </div>
          </Field>
          <Field label="Tonalidad" optional>
            <Select
              value={keyAuto ? AUTO_KEY : (musicalKey ?? NO_KEY)}
              onValueChange={(v) => {
                if (v === AUTO_KEY) return autoOn("key");
                setKeyAuto(false);
                setMusicalKey(v === NO_KEY ? null : v);
              }}
            >
              <SelectTrigger className="data h-11 w-full rounded-md bg-card data-[size=default]:h-11 dark:bg-card" aria-label="Tonalidad">
                <SelectValue>
                  {keyAuto
                    ? detect.busy
                      ? "Auto…"
                      : musicalKey
                        ? `${musicalKey} · auto`
                        : "Autodetectar"
                    : (musicalKey ?? "No sé / ninguna")}
                </SelectValue>
              </SelectTrigger>
              <SelectContent className="max-h-72">
                <SelectItem value={AUTO_KEY}>Autodetectar</SelectItem>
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
        {(bpmAuto || keyAuto) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted-foreground" aria-live="polite">
            {!audioSource ? (
              <span>Se detectan solos cuando elijas el mp3.</span>
            ) : detect.busy ? (
              <span className="flex items-center gap-2">
                <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} /> Escuchando el tema para sacar el BPM y el tono…
              </span>
            ) : detect.got ? (
              <>
                <span>
                  {[
                    bpmAuto && (detect.got.bpm ? null : "No encontré un pulso claro: escribí el BPM o dejalo vacío."),
                    keyAuto && (detect.got.key ? null : "No encontré el tono: elegilo o dejalo en ninguna."),
                  ]
                    .filter(Boolean)
                    .join(" ") || "Detectado. Si no te cierra, cambialo."}
                </span>
                {bpmAuto && detect.got.bpm && (
                  <span className="flex items-center gap-1.5">
                    <span>¿Va al doble o a la mitad?</span>
                    {[
                      ["÷2", 0.5],
                      ["×2", 2],
                    ].map(([label, f]) => {
                      const v = Math.round(Number(bpm || detect.got?.bpm) * (f as number));
                      return (
                        <button
                          key={label}
                          type="button"
                          disabled={v < 40 || v > 250}
                          onClick={() => {
                            setBpm(String(v));
                            setBpmAuto(false);
                          }}
                          className="data rounded-sm border border-wave px-1.5 py-0.5 text-foreground hover:border-muted-foreground disabled:opacity-40"
                          aria-label={`Usar ${v} BPM`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </span>
                )}
              </>
            ) : null}
          </div>
        )}
      </div>

      <Field label="Tipo">
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Tipo">
          {TRACK_KINDS.map((k) => (
            <ChipButton
              key={k.value}
              role="radio"
              aria-checked={kind === k.value}
              aria-pressed={undefined}
              active={kind === k.value}
              onClick={() => setKind(k.value)}
            >
              {k.label}
            </ChipButton>
          ))}
        </div>
      </Field>

      <Field label="Estilo" optional>
        <ChoiceWithOther label="Estilo" options={styleOptions} value={style} onChange={setStyle} placeholder="Ej.: Guaracha" />
      </Field>

      <Field label="Mood" optional>
        <ChoiceWithOther label="Mood" options={moodOptions} value={mood} onChange={setMood} placeholder="Ej.: Calle" />
      </Field>

      {!editing && audio && session && (
        <div className="-mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 text-xs text-muted-foreground" aria-live="polite">
          {aiTags.busy ? (
            <span className="flex items-center gap-2">
              <Loader2 className="size-3.5 animate-spin" strokeWidth={1.5} /> La IA está escuchando el tema…
            </span>
          ) : aiTags.got ? (
            <span>
              Sugerido por IA: <span className="data text-chip">{aiTags.got}</span>. Cambialo si no va.
            </span>
          ) : (
            <span>¿No sabés qué estilo o mood ponerle?</span>
          )}
          {!aiTags.busy && (
            <Button type="button" variant="outline" size="sm" onClick={() => void runSuggest(audio, title, true)}>
              {aiTags.got ? "Sugerir de nuevo" : "Sugerir con IA"}
            </Button>
          )}
        </div>
      )}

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
            Tip: subí el mp3 para escuchar con tu tag de voz. Para cobrar, conectá tu Mercado Pago en{" "}
            <Link href="/vender" className="text-chip underline underline-offset-4">
              Cobros
            </Link>
            .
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

      <VideoField value={videoUrl} onChange={setVideoUrl} error={errors.video} />

      <Field label="Créditos" optional error={errors.credits} hint="Quién hizo qué. Con @ enlaza al perfil de MUTE.">
        <CreditsEditor value={credits} onChange={setCredits} />
      </Field>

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
          stage={
            step === "detect"
              ? "Analizando BPM y tono"
              : step === "cover"
                ? "Render portada"
                : step === "audio"
                  ? "Render audio"
                  : "Guardando en MUTE"
          }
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

/** Pide al servidor el link completo de un link corto de TikTok. */
async function resolveTikTok(link: string) {
  let res: Response;
  try {
    res = await fetch("/api/video-link", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: link }),
    });
  } catch {
    throw new Error("No pudimos abrir ese link de TikTok. Revisá tu conexión.");
  }
  const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
  if (!res.ok || !data.url) throw new Error(data.error ?? "No pudimos abrir ese link de TikTok. Copiá el link completo del video.");
  return data.url;
}

/** Campo del link al videoclip, con aviso de qué plataforma se reconoció. */
function VideoField({ value, onChange, error }: { value: string; onChange: (v: string) => void; error?: string }) {
  const found = parseVideoUrl(value);
  const short = !found && isTikTokShortLink(value);
  const liveError = value.trim() && !found && !short ? videoUrlError(value) : null;
  return (
    <Field
      label="Videoclip"
      htmlFor="video"
      optional
      error={error ?? liveError ?? undefined}
      hint={
        found
          ? `Video de ${VIDEO_PROVIDER_LABEL[found.provider]}: se va a ver en la página del tema.`
          : short
            ? "Link de TikTok: lo abrimos al guardar."
            : "Pegá el link de YouTube, TikTok o Instagram. El video sigue en esa plataforma."
      }
    >
      <Input
        id="video"
        type="url"
        inputMode="url"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={300}
        placeholder="https://youtu.be/…"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
    </Field>
  );
}
