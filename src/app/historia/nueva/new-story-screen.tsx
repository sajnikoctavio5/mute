"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { FileAudio, ImagePlus, Loader2, Minus, Music, Pause, Play, Plus, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ShareTrackSheet } from "@/components/chat/share-track-sheet";
import { Field, inputClass, textareaClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { ChipButton } from "@/components/mute/tag";
import { usePlayer } from "@/components/player/player-provider";
import { TrimWave } from "@/components/stories/trim-wave";
import { Cover } from "@/components/tracks/cover";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { EmptyState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { barsBetween, loudestStart, readWave, type Wave } from "@/lib/audio-peaks";
import { formatTime, friendlyError } from "@/lib/format";
import { compressImage } from "@/lib/images";
import { cutMp3 } from "@/lib/mp3-cut";
import { getTrack } from "@/lib/queries";
import { removeOwnFile, uploadOwnFile } from "@/lib/storage";
import { createStory, STORY_BARS, STORY_MAX_SECONDS, STORY_MIN_SECONDS } from "@/lib/stories";
import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";

const LENGTHS = [10, 15, STORY_MAX_SECONDS];
const MAX_MB = 30;

/** De dónde sale el fragmento: un tema de MUTE o un mp3 del celu. */
type Source = { track: Track; file?: undefined } | { track?: undefined; file: File };
type Loaded = { wave: Wave; raw: ArrayBuffer; url: string };

/** Nueva historia: elegís el audio, el pedazo que querés y listo. Con ?tema=<id> arranca con ese tema. */
export function NewStoryScreen() {
  const router = useRouter();
  const trackId = useSearchParams().get("tema");
  const { ready, me, requireAccount } = useAccountGate();
  const [source, setSource] = useState<Source | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const [length, setLength] = useState(15);
  const [start, setStart] = useState(0);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const duration = loaded ? Math.min(length, Math.floor(loaded.wave.seconds * 10) / 10) : length;

  /* ---------- Elegir y leer el audio ---------- */
  const job = useRef(0);
  const open = useCallback(async (next: Source) => {
    const id = ++job.current;
    setSource(next);
    setLoaded(null);
    setError(null);
    try {
      let raw: ArrayBuffer;
      if (next.file) raw = await next.file.arrayBuffer();
      else {
        const res = await fetch(publicUrl("audio", next.track.audio_path)!);
        if (!res.ok) throw new Error("network");
        raw = await res.arrayBuffer();
      }
      const wave = await readWave(raw);
      if (id !== job.current) return;
      if (wave.seconds < STORY_MIN_SECONDS) {
        setSource(null);
        setError(`Es muy corto: tiene que durar al menos ${STORY_MIN_SECONDS} segundos.`);
        return;
      }
      setStart(Math.floor(loudestStart(wave, Math.min(15, wave.seconds)) * 10) / 10);
      setLength(15);
      setLoaded({ wave, raw, url: URL.createObjectURL(new Blob([raw], { type: "audio/mpeg" })) });
    } catch (err) {
      if (id !== job.current) return;
      setSource(null);
      setError(friendlyError(err));
    }
  }, []);

  useEffect(() => {
    if (!trackId) return;
    let alive = true;
    getTrack(trackId).then(
      (t) => {
        if (!alive) return;
        if (!t || t.is_private) setError("Ese tema es privado o ya no existe. Elegí otro.");
        else void open({ track: t });
      },
      (err) => alive && setError(friendlyError(err)),
    );
    return () => {
      alive = false;
    };
  }, [trackId, open]);

  function pickFile(f: File | undefined) {
    if (!f) return;
    if (f.type !== "audio/mpeg" && !/\.mp3$/i.test(f.name)) return setError("Tiene que ser un mp3.");
    if (f.size > MAX_MB * 1024 * 1024) return setError(`Pesa mucho: el máximo es ${MAX_MB} MB.`);
    setTitle(f.name.replace(/\.mp3$/i, "").replace(/[_-]+/g, " ").trim().slice(0, 80));
    void open({ file: f });
  }

  function reset() {
    job.current++;
    setSource(null);
    setLoaded(null);
    setError(null);
  }

  /* ---------- Escuchar el fragmento en loop ---------- */
  const audio = useRef<HTMLAudioElement>(null);
  const playhead = useRef<HTMLSpanElement>(null);
  const [playing, setPlaying] = useState(false);
  const { isPlaying: playerOn, toggle: togglePlayer } = usePlayer();

  const url = loaded?.url;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  const photoUrl = photo?.url;
  useEffect(() => () => void (photoUrl && URL.revokeObjectURL(photoUrl)), [photoUrl]);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    const tick = () => {
      const a = audio.current;
      if (a) {
        if (a.currentTime >= start + duration || a.currentTime < start - 0.3 || a.ended) {
          a.currentTime = start;
          if (a.paused) void a.play().catch(() => undefined);
        }
        const part = Math.min(1, Math.max(0, (a.currentTime - start) / duration));
        if (playhead.current) playhead.current.style.left = `${part * 100}%`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, start, duration]);

  function togglePreview() {
    const a = audio.current;
    if (!a) return;
    if (playing) {
      a.pause();
      setPlaying(false);
      return;
    }
    if (playerOn) togglePlayer();
    a.currentTime = start;
    a.play().then(
      () => setPlaying(true),
      () => toast.error("No se pudo reproducir. Probá de nuevo."),
    );
  }

  const move = (to: number) => setStart(Math.round(Math.min(Math.max(0, (loaded?.wave.seconds ?? 0) - duration), Math.max(0, to)) * 10) / 10);

  function changeLength(s: number) {
    setLength(s);
    const total = loaded?.wave.seconds ?? 0;
    setStart((v) => Math.floor(Math.max(0, Math.min(v, total - Math.min(s, total))) * 10) / 10);
  }

  /* ---------- Publicar ---------- */
  async function publish() {
    if (!me || !source || !loaded || progress !== null) return;
    if (source.file && !title.trim()) return setError("Ponele un título.");
    setError(null);
    audio.current?.pause();
    setPlaying(false);
    setProgress(0);
    const uploaded: ["audio" | "covers", string][] = [];
    try {
      let audioPath: string | null = null;
      let coverPath: string | null = null;
      if (source.file) {
        // Se sube solo el pedacito: el tema entero no sale del celu.
        const piece = new Blob([cutMp3(new Uint8Array(loaded.raw), start, duration)], { type: "audio/mpeg" });
        audioPath = await uploadOwnFile("audio", me.id, piece, {
          ext: "mp3",
          prefix: "historia-",
          contentType: "audio/mpeg",
          onProgress: setProgress,
        });
        uploaded.push(["audio", audioPath]);
      }
      if (photo) {
        coverPath = await uploadOwnFile("covers", me.id, photo.blob, { ext: "jpg", prefix: "historia-", contentType: "image/jpeg" });
        uploaded.push(["covers", coverPath]);
      }
      await createStory({
        user_id: me.id,
        track_id: source.track?.id ?? null,
        audio_path: audioPath,
        cover_path: coverPath,
        title: source.file ? title.trim() : null,
        caption: caption.trim() || null,
        start_s: source.file ? 0 : start,
        duration_s: duration,
        peaks: barsBetween(loaded.wave, start, start + duration, STORY_BARS),
      });
      toast.success("Historia publicada. Dura 24 horas.");
      router.replace("/");
    } catch (err) {
      for (const [bucket, path] of uploaded) void removeOwnFile(bucket, path, me.id);
      setError(friendlyError(err));
      setProgress(null);
    }
  }

  async function pickPhoto(f: File | undefined) {
    if (!f) return;
    try {
      const blob = await compressImage(f);
      setPhoto({ blob, url: URL.createObjectURL(blob) });
    } catch {
      setError("No pudimos leer esa imagen. Probá con otra.");
    }
  }

  if (!ready) return <ScreenSkeleton />;

  const shownTitle = source?.track?.title ?? title;
  const cover = photo?.url ?? publicUrl("covers", source?.track?.cover_path);

  return (
    <>
      <TopBar back title="Nueva historia" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-6 px-gutter pt-4 pb-12">
        {!me ? (
          <EmptyState
            title="Para subir una historia necesitás una cuenta."
            action={<Button onClick={() => requireAccount("historia", undefined, `/historia/nueva${trackId ? `?tema=${trackId}` : ""}`)}>Entrar o crear cuenta</Button>}
          />
        ) : !source ? (
          <>
            <header className="flex flex-col gap-2">
              <h1 className="font-heading text-title">Un pedacito, 24 horas</h1>
              <p className="text-base text-muted-foreground">Elegí hasta {STORY_MAX_SECONDS} segundos. Después podés dejarla fija en tu perfil.</p>
            </header>
            <div className="flex flex-col gap-3">
              <SourceButton
                icon={<Music strokeWidth={1.5} />}
                title="Un tema que ya está en MUTE"
                text="Tuyo o de otra persona, con el link al tema entero."
                onClick={() => setPicking(true)}
              />
              <SourceButton
                icon={<FileAudio strokeWidth={1.5} />}
                title="Un tema nuevo, desde un mp3"
                text="Se sube solo el fragmento. El resto no sale de tu dispositivo."
                onClick={() => input.current?.click()}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center gap-4">
              <Cover id={source.track?.id ?? shownTitle} title={shownTitle} src={cover} alt="" className="size-20" />
              <div className="flex min-w-0 flex-1 flex-col">
                <p className="font-heading truncate text-xl leading-tight">{shownTitle || "Sin título"}</p>
                <p className="truncate text-sm text-muted-foreground">
                  {source.track ? `@${source.track.profile?.username ?? "anónimo"}` : source.file.name}
                </p>
              </div>
              <Button variant="ghost" size="icon" aria-label="Elegir otro audio" disabled={progress !== null} onClick={reset}>
                <X strokeWidth={1.5} />
              </Button>
            </div>

            {!loaded ? (
              <div className="flex flex-col gap-3" role="status">
                <Skeleton className="h-24 w-full bg-card" />
                <p className="text-sm text-muted-foreground">Leyendo la onda…</p>
              </div>
            ) : (
              <section className="flex flex-col gap-4 rounded-lg bg-card p-4" aria-label="Elegir el fragmento">
                <audio ref={audio} src={loaded.url} preload="auto" className="hidden" />
                <TrimWave wave={loaded.wave} start={start} duration={duration} onChange={setStart} playhead={playhead} />
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={playing ? "Pausar" : "Escuchar el fragmento"}
                    onClick={togglePreview}
                    className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors hover:bg-primary-hover"
                  >
                    {playing ? <Pause className="size-5 fill-current" strokeWidth={0} /> : <Play className="size-5 translate-x-[1.5px] fill-current" strokeWidth={0} />}
                  </button>
                  <span className="data flex-1 text-sm">
                    {formatTime(start)} – {formatTime(start + duration)}
                  </span>
                  <Button variant="outline" size="icon" aria-label="Un segundo antes" onClick={() => move(start - 1)}>
                    <Minus strokeWidth={1.5} />
                  </Button>
                  <Button variant="outline" size="icon" aria-label="Un segundo después" onClick={() => move(start + 1)}>
                    <Plus strokeWidth={1.5} />
                  </Button>
                </div>
                <div className="flex items-center gap-2" role="group" aria-label="Duración">
                  <span className="section-label mr-1">Duración</span>
                  {LENGTHS.map((s) => (
                    <ChipButton key={s} mono active={length === s} onClick={() => changeLength(s)}>
                      {s} s
                    </ChipButton>
                  ))}
                </div>
              </section>
            )}

            {source.file && (
              <Field label="Título" htmlFor="story-title">
                <Input id="story-title" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
              </Field>
            )}
            <Field label="Texto" htmlFor="story-caption" optional>
              <Textarea
                id="story-caption"
                value={caption}
                maxLength={150}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Busco voz para esto"
                className={`${textareaClass} min-h-20`}
              />
            </Field>
            {source.file && (
              <label className="flex h-11 w-fit cursor-pointer items-center gap-2 rounded-md bg-elevated px-4 text-sm font-semibold transition-colors focus-within:outline-2 focus-within:outline-ring hover:bg-raised">
                <ImagePlus className="size-4" strokeWidth={1.5} /> {photo ? "Cambiar la foto" : "Sumar una foto"}
                <input type="file" accept="image/*" className="sr-only" onChange={(e) => void pickPhoto(e.target.files?.[0])} />
              </label>
            )}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}
            <Button size="lg" disabled={!loaded || progress !== null} onClick={() => void publish()}>
              {progress !== null && <Loader2 className="animate-spin" />}
              {progress === null ? "Publicar historia" : progress > 0 && progress < 1 ? `Subiendo ${Math.round(progress * 100)} %` : "Publicando…"}
            </Button>
          </>
        )}
        <input
          ref={input}
          type="file"
          accept="audio/mpeg,.mp3"
          className="hidden"
          onChange={(e) => {
            pickFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <ShareTrackSheet
          open={picking}
          onOpenChange={setPicking}
          title="Elegí un tema"
          description="Después marcás qué parte va a la historia."
          onlyPublic
          onPick={(t) => void open({ track: t })}
        />
      </main>
    </>
  );
}

function SourceButton({ icon, title, text, onClick }: { icon: React.ReactNode; title: string; text: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-4 rounded-lg bg-card p-4 text-left transition-colors hover:bg-elevated"
    >
      <span className="flex size-12 shrink-0 items-center justify-center rounded-md bg-elevated text-chip [&_svg]:size-5">{icon}</span>
      <span className="flex flex-col">
        <span className="text-base font-semibold">{title}</span>
        <span className="text-sm text-muted-foreground">{text}</span>
      </span>
    </button>
  );
}
