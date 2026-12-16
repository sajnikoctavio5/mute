"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Copy, Download, Mic, Minus, PenLine, Play, Plus, Repeat, RotateCcw, Square, Timer, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { usePlayer, usePlayerTime, type PlayerTrack } from "@/components/player/player-provider";
import { LyricsAi } from "@/components/practice/lyrics-ai";
import { StemsCard } from "@/components/practice/stems-card";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  getEngineStatus,
  getPractice,
  resetPractice,
  setPracticeLoop,
  setPracticePitch,
  setPracticeTempo,
  subscribeEngine,
  subscribePractice,
} from "@/lib/audio-fx";
import { formatTime } from "@/lib/format";
import { lineSyllables } from "@/lib/syllables";
import type { Track } from "@/lib/types";
import { cn } from "@/lib/utils";

/*
  Pestaña "Editar tema" de cada tema: herramientas para que el artista escriba y practique arriba del beat.
  Tono y tempo cambian solo lo que escucha esta persona (el archivo no se toca y no cuenta plays de más).
  La letra se guarda en este dispositivo; las tomas quedan hasta cerrar la página (se pueden descargar).
*/

const NOTES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const ALIASES: Record<string, string> = { Db: "C#", "D#": "Eb", Gb: "F#", "G#": "Ab", "A#": "Bb" };

/** "Fm" + 2 semitonos → "Gm". Si no entiende la tonalidad, null. */
function transposeKey(key: string | null, semitones: number) {
  const m = key?.trim().match(/^([A-G][#b]?)(.*)$/);
  if (!m) return null;
  const root = ALIASES[m[1]] ?? m[1];
  const i = NOTES.indexOf(root);
  if (i < 0) return null;
  return NOTES[(((i + semitones) % 12) + 12) % 12] + m[2];
}

const cardClass = "flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-5";
const stepBtn =
  "flex size-11 shrink-0 items-center justify-center rounded-md border border-border bg-background text-chip transition-colors hover:border-wave hover:bg-elevated disabled:opacity-30";

function signed(n: number) {
  return n > 0 ? `+${n}` : n < 0 ? `−${Math.abs(n)}` : "0";
}

type Take = { id: string; url: string; ext: string; beatStart: number; seconds: number; createdAt: number };

export function PracticePanel({ track, pt, canDownload }: { track: Track; pt: PlayerTrack; canDownload: boolean }) {
  const { current, isPlaying, play, toggle, seek } = usePlayer();
  const { time } = usePlayerTime();
  const practice = useSyncExternalStore(subscribePractice, getPractice, getPractice);
  const engine = useSyncExternalStore(subscribeEngine, getEngineStatus, getEngineStatus);
  const loadingEngine = engine.stage === "conectando" || engine.stage === "cargando";
  const isCurrent = current?.id === track.id;
  const mine = practice.trackId === track.id;
  const semitones = mine ? practice.semitones : 0;
  const tempo = mine ? practice.tempo : 1;
  const loop = mine ? practice.loop : null;
  const bpm = track.bpm ?? null;
  const bar = bpm ? (4 * 60) / bpm : null; // segundos por compás de 4 tiempos

  /* ---------- Tono ---------- */
  const [pitchError, setPitchError] = useState(false);
  const [pitchBusy, setPitchBusy] = useState(false);
  const changePitch = useCallback(
    async (next: number) => {
      const v = Math.max(-12, Math.min(12, next));
      setPitchBusy(true);
      const ok = await setPracticePitch(track.id, v);
      setPitchBusy(false);
      setPitchError(!ok);
      if (!ok) toast.error("Este navegador no deja cambiar el tono del tema");
    },
    [track.id],
  );
  const newKey = transposeKey(track.musical_key, semitones);

  /* ---------- Loop ---------- */
  const loopLen = bar ? bar * 8 : 15;
  const startLoopHere = () => {
    const from = bar ? Math.floor((isCurrent ? time : 0) / bar) * bar : Math.max(0, (isCurrent ? time : 0) - 1);
    setPracticeLoop(track.id, { start: from, end: from + loopLen });
    if (!isCurrent) play(pt, undefined, from);
    else seek(from);
  };
  const moveLoop = (bars: number) => {
    if (!loop) return;
    const step = bar ?? 5;
    const start = Math.max(0, loop.start + bars * step);
    setPracticeLoop(track.id, { start, end: start + loopLen });
    if (isCurrent) seek(start);
  };
  const barNumber = (s: number) => (bar ? Math.floor(s / bar) + 1 : null);
  const beatNow = bar && isCurrent ? Math.floor((time % bar) / (bar / 4)) + 1 : null;

  /* ---------- Letra ---------- */
  const storeKey = `mute:letra:${track.id}`;
  const [lyrics, setLyrics] = useState(() => {
    if (typeof window === "undefined") return "";
    try {
      return localStorage.getItem(storeKey) ?? "";
    } catch {
      return "";
    }
  });
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        if (lyrics) localStorage.setItem(storeKey, lyrics);
        else localStorage.removeItem(storeKey);
      } catch {
        /* sin lugar: no pasa nada */
      }
    }, 400);
    return () => clearTimeout(id);
  }, [lyrics, storeKey]);
  const lines = useMemo(
    () =>
      lyrics
        .split("\n")
        .map((text, i) => ({ i, text, n: lineSyllables(text) }))
        .filter((l) => l.text.trim()),
    [lyrics],
  );
  const words = useMemo(() => lyrics.split(/\s+/).filter((w) => w && !/^\[\d+:\d+\]$/.test(w)).length, [lyrics]);
  const markTime = () => {
    const el = area.current;
    const mark = `[${formatTime(isCurrent ? time : 0)}] `;
    if (!el) return setLyrics((l) => l + mark);
    const { selectionStart: a, selectionEnd: b } = el;
    const lineStart = lyrics.lastIndexOf("\n", a - 1) + 1;
    // La marca va al principio de la línea donde estás escribiendo.
    const next = lyrics.slice(0, lineStart) + mark + lyrics.slice(lineStart);
    setLyrics(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + mark.length, b + mark.length);
    });
  };
  const [aiOpen, setAiOpen] = useState(false);
  const insertLyrics = (text: string) => setLyrics((l) => (l.trim() ? `${l.replace(/\s+$/, "")}\n\n${text}` : text));
  const copyLyrics = async () => {
    try {
      await navigator.clipboard.writeText(lyrics);
      toast.success("Letra copiada");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  /* ---------- Grabar una toma ---------- */
  const [recording, setRecording] = useState(false);
  const [takes, setTakes] = useState<Take[]>([]);
  const recorder = useRef<MediaRecorder | null>(null);
  const takeStart = useRef({ beat: 0, at: 0 });
  const takeAudio = useRef<HTMLAudioElement | null>(null);

  useEffect(
    () => () => {
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
      takeAudio.current?.pause();
    },
    [],
  );
  // Las URLs de las tomas se liberan al salir de la pestaña.
  const takesRef = useRef(takes);
  useEffect(() => {
    takesRef.current = takes;
  }, [takes]);
  useEffect(() => () => takesRef.current.forEach((t) => URL.revokeObjectURL(t.url)), []);

  const startRecording = async () => {
    if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      return toast.error("Este navegador no deja grabar");
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      });
    } catch {
      return toast.error("Sin permiso para el micrófono. Habilitalo en el navegador y probá de nuevo.");
    }
    const rec = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      stream.getTracks().forEach((t) => t.stop());
      const type = rec.mimeType || "audio/webm";
      const blob = new Blob(chunks, { type });
      // Safari graba en mp4, Chrome y Firefox en webm/ogg.
      const ext = /mp4|aac/.test(type) ? "m4a" : /ogg/.test(type) ? "ogg" : "webm";
      const seconds = (Date.now() - takeStart.current.at) / 1000;
      setTakes((ts) => [
        { id: crypto.randomUUID(), url: URL.createObjectURL(blob), ext, beatStart: takeStart.current.beat, seconds, createdAt: Date.now() },
        ...ts,
      ]);
      setRecording(false);
    };
    const beat = loop ? loop.start : isCurrent ? time : 0;
    takeStart.current = { beat, at: Date.now() };
    recorder.current = rec;
    rec.start();
    setRecording(true);
    // Arranca el beat junto con la grabación.
    if (!isCurrent) play(pt, undefined, beat);
    else {
      seek(beat);
      if (!isPlaying) toggle();
    }
  };
  const stopRecording = () => {
    recorder.current?.stop();
    recorder.current = null;
    if (isPlaying && isCurrent) toggle();
  };
  const playWithBeat = (t: Take) => {
    takeAudio.current?.pause();
    const a = new Audio(t.url);
    takeAudio.current = a;
    if (!isCurrent) play(pt, undefined, t.beatStart);
    else {
      seek(t.beatStart);
      if (!isPlaying) toggle();
    }
    void a.play().catch(() => {});
  };
  const removeTake = (id: string) =>
    setTakes((ts) => {
      const t = ts.find((x) => x.id === id);
      if (t) URL.revokeObjectURL(t.url);
      return ts.filter((x) => x.id !== id);
    });

  const changed = semitones !== 0 || tempo !== 1 || !!loop;

  return (
    // Celu: una columna. Compu: grilla de 12 (tono · tempo · loop arriba; letra ancha con stems y tomas al costado).
    <div className="grid gap-4 sm:grid-cols-2 lg:@split:grid-cols-12">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:col-span-2 lg:@split:col-span-12">
        <p className="text-sm text-muted-foreground">Solo cambia lo que escuchás vos: el tema original no se toca.</p>
        {changed && (
          <Button variant="ghost" size="sm" onClick={() => resetPractice()}>
            <RotateCcw strokeWidth={1.5} /> Volver al original
          </Button>
        )}
      </div>

      {!isCurrent && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-wave px-4 py-3 sm:col-span-2 lg:@split:col-span-12">
          <span className="text-sm">Dale play y practicá arriba del beat.</span>
          <Button size="sm" onClick={() => play(pt)}>
            <Play strokeWidth={1.5} /> Reproducir
          </Button>
        </div>
      )}

      {/* ---------- Tono ---------- */}
        <section className={cn(cardClass, "lg:@split:col-span-4")} aria-labelledby="p-tono">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="p-tono" className="font-semibold">Tono</h3>
            <span className="text-xs text-muted-foreground">Sin cambiar la velocidad</span>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className={stepBtn} onClick={() => void changePitch(semitones - 1)} disabled={semitones <= -12} aria-label="Bajar un semitono">
              <Minus className="size-4" strokeWidth={1.5} />
            </button>
            <div className="flex flex-1 flex-col items-center text-center">
              <span className={cn("data text-2xl", semitones !== 0 && "text-primary")}>
                {semitones === 0 ? "Original" : `${signed(semitones)} st`}
              </span>
              <span className="text-xs text-muted-foreground">
                {newKey
                  ? semitones === 0
                    ? `Tonalidad: ${newKey}`
                    : `Ahora suena en ${newKey}`
                  : semitones === 0
                    ? "Subí o bajá hasta 12 semitonos"
                    : `${Math.abs(semitones)} ${Math.abs(semitones) === 1 ? "semitono" : "semitonos"} ${semitones > 0 ? "arriba" : "abajo"}`}
              </span>
            </div>
            <button type="button" className={stepBtn} onClick={() => void changePitch(semitones + 1)} disabled={semitones >= 12} aria-label="Subir un semitono">
              <Plus className="size-4" strokeWidth={1.5} />
            </button>
          </div>
          <Slider
            min={-12}
            max={12}
            step={1}
            value={[semitones]}
            onValueChange={([v]) => void changePitch(v)}
            aria-label="Semitonos"
          />
          {(pitchBusy || loadingEngine) && (
            <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
              <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out"
                  style={{ width: `${Math.round(Math.max(0.08, engine.progress) * 100)}%` }}
                />
              </div>
              <span className="data text-[11px] text-muted-foreground">
                {engine.stage === "cargando" ? "Cargando el procesador de tono" : "Conectando el audio"} ·{" "}
                {Math.round(Math.max(0.08, engine.progress) * 100)} % · tarda unos segundos, solo la primera vez
              </span>
            </div>
          )}
          {engine.stage === "basico" && !pitchBusy && (
            <p className="text-xs text-muted-foreground">Tu navegador no pudo cargar el procesador profesional: está usando el básico, que suena peor.</p>
          )}
          {pitchError && <p className="text-xs text-destructive">Tu navegador no deja cambiar el tono. Probá con Chrome.</p>}
        </section>

        {/* ---------- Tempo ---------- */}
        <section className={cn(cardClass, "lg:@split:col-span-4")} aria-labelledby="p-tempo">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="p-tempo" className="font-semibold">Tempo</h3>
            <span className="text-xs text-muted-foreground">Sin cambiar el tono</span>
          </div>
          <div className="flex items-center gap-3">
            <button type="button" className={stepBtn} onClick={() => setPracticeTempo(track.id, Math.max(0.5, Math.round((tempo - 0.05) * 100) / 100))} disabled={tempo <= 0.5} aria-label="Más lento">
              <Minus className="size-4" strokeWidth={1.5} />
            </button>
            <div className="flex flex-1 flex-col items-center text-center">
              <span className={cn("data text-2xl", tempo !== 1 && "text-primary")}>
                {bpm ? `${Math.round(bpm * tempo)} BPM` : `${Math.round(tempo * 100)} %`}
              </span>
              <span className="text-xs text-muted-foreground">
                {tempo === 1 ? "Velocidad original" : `${Math.round(tempo * 100)} % de la original${bpm ? ` (${bpm} BPM)` : ""}`}
              </span>
            </div>
            <button type="button" className={stepBtn} onClick={() => setPracticeTempo(track.id, Math.min(1.5, Math.round((tempo + 0.05) * 100) / 100))} disabled={tempo >= 1.5} aria-label="Más rápido">
              <Plus className="size-4" strokeWidth={1.5} />
            </button>
          </div>
          <Slider
            min={50}
            max={150}
            step={1}
            value={[Math.round(tempo * 100)]}
            onValueChange={([v]) => setPracticeTempo(track.id, v / 100)}
            aria-label="Tempo en porcentaje"
          />
        </section>

      {/* ---------- Loop ---------- */}
      <section className={cn(cardClass, "sm:col-span-2 lg:@split:col-span-4")} aria-labelledby="p-loop">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 id="p-loop" className="flex items-center gap-2 font-semibold">
              <Repeat className="size-4" strokeWidth={1.5} /> {bar ? "Loop de 8 compases" : "Loop de 15 segundos"}
            </h3>
            <span className="text-xs text-muted-foreground">
              {bar ? "Repetí la misma parte hasta que el flow salga solo." : "Este tema no tiene BPM cargado: el loop va por segundos."}
            </span>
          </div>
          <Switch
            checked={!!loop}
            onCheckedChange={(on) => (on ? startLoopHere() : setPracticeLoop(track.id, null))}
            aria-label="Prender o apagar el loop"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {loop ? (
            <>
              <span className="data rounded-sm bg-primary/15 px-2 py-1 text-xs text-primary">
                {bar ? `Compases ${barNumber(loop.start)}–${(barNumber(loop.start) ?? 0) + 7}` : `${formatTime(loop.start)} a ${formatTime(loop.end)}`}
              </span>
              <Button variant="outline" size="sm" onClick={() => moveLoop(-1)} disabled={loop.start <= 0}>
                ← {bar ? "1 compás" : "5 s"}
              </Button>
              <Button variant="outline" size="sm" onClick={() => moveLoop(1)}>
                {bar ? "1 compás" : "5 s"} →
              </Button>
              <Button variant="ghost" size="sm" onClick={startLoopHere}>
                Desde acá
              </Button>
            </>
          ) : (
            <span className="text-xs text-muted-foreground">Al prenderlo, arranca en el compás que está sonando.</span>
          )}
          {bar && isCurrent && (
            <span className="data ml-auto flex items-center gap-1.5 text-xs text-muted-foreground">
              Compás <span className="text-chip">{barNumber(time)}</span> · tiempo
              <span className="flex gap-1" aria-label={`Tiempo ${beatNow} de 4`}>
                {[1, 2, 3, 4].map((b) => (
                  <span key={b} className={cn("size-2 rounded-full", b === beatNow && isPlaying ? "bg-primary" : "bg-wave")} />
                ))}
              </span>
            </span>
          )}
        </div>
      </section>

      {/* ---------- Letra ---------- */}
      <section className={cn(cardClass, "sm:col-span-2 lg:@split:col-span-8 lg:@split:row-span-2")} aria-labelledby="p-letra">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="p-letra" className="font-semibold">Letra</h3>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setAiOpen((o) => !o)} aria-expanded={aiOpen}>
              <PenLine strokeWidth={1.5} /> Ayuda IA
            </Button>
            <Button variant="outline" size="sm" onClick={markTime} title="Pone el segundo que está sonando al principio de la línea">
              <Timer strokeWidth={1.5} /> Marcar {formatTime(isCurrent ? time : 0)}
            </Button>
            <Button variant="outline" size="sm" onClick={() => void copyLyrics()} disabled={!lyrics}>
              <Copy strokeWidth={1.5} /> Copiar
            </Button>
          </div>
        </div>
        {aiOpen && (
          <LyricsAi
            lyrics={lyrics}
            context={{ title: track.title, bpm: track.bpm ?? null, key: track.musical_key, style: track.style, mood: track.mood }}
            onInsert={insertLyrics}
            onClose={() => setAiOpen(false)}
          />
        )}
        <div className="grid gap-4 lg:flex-1 lg:grid-cols-[minmax(0,1fr)_150px]">
          <textarea
            ref={area}
            value={lyrics}
            onChange={(e) => setLyrics(e.target.value)}
            placeholder={"Escribí acá mientras suena el beat.\nCada línea muestra cuántas sílabas tiene, para que las barras te queden parejas."}
            aria-label="Letra"
            spellCheck
            className="min-h-64 w-full resize-y lg:h-full rounded-md border border-border bg-background p-3 font-mono text-[14px] leading-7 outline-none focus-visible:border-primary/60"
          />
          <div className="flex flex-col gap-1.5">
            <span className="section-label">Sílabas</span>
            {lines.length ? (
              <ol className="data flex max-h-64 flex-col gap-1 overflow-y-auto text-xs">
                {lines.map((l) => (
                  <li key={l.i} className="flex items-baseline gap-2">
                    <span className="w-5 shrink-0 text-right text-muted-foreground">{l.i + 1}</span>
                    <span className="text-chip">{l.n}</span>
                    <span className="h-1.5 rounded-full bg-primary/60" style={{ width: `${Math.min(80, l.n * 4)}px` }} aria-hidden />
                  </li>
                ))}
              </ol>
            ) : (
              <span className="text-xs text-muted-foreground">Aparecen cuando escribas.</span>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {words} {words === 1 ? "palabra" : "palabras"} · se guarda sola en este dispositivo · las sílabas son aproximadas
        </p>
      </section>

      {/* ---------- Stems ---------- */}
      <StemsCard trackId={track.id} title={track.title} pt={pt} canDownload={canDownload} className="sm:col-span-2 lg:@split:col-span-4" />

      {/* ---------- Tomas ---------- */}
      <section className={cn(cardClass, "sm:col-span-2 lg:@split:col-span-4")} aria-labelledby="p-tomas">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-0.5">
            <h3 id="p-tomas" className="font-semibold">Grabar una toma</h3>
            <span className="text-xs text-muted-foreground">Con auriculares, así el micrófono graba solo tu voz.</span>
          </div>
          {recording ? (
            <Button variant="destructive" onClick={stopRecording}>
              <Square strokeWidth={1.5} /> Parar
            </Button>
          ) : (
            <Button onClick={() => void startRecording()}>
              <Mic strokeWidth={1.5} /> Grabar
            </Button>
          )}
        </div>
        {recording && (
          <p className="flex items-center gap-2 text-sm text-primary">
            <span className="size-2 animate-pulse rounded-full bg-primary" /> Grabando… el beat arranca solo.
          </p>
        )}
        {takes.length > 0 && (
          <ul className="flex flex-col gap-2">
            {takes.map((t, i) => (
              <li key={t.id} className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-background p-2">
                <span className="data w-14 shrink-0 text-xs text-muted-foreground">Toma {takes.length - i}</span>
                <span className="data text-xs text-muted-foreground">
                  {formatTime(t.beatStart)} · {formatTime(t.seconds)}
                </span>
                <div className="ml-auto flex gap-1">
                  <Button variant="outline" size="sm" onClick={() => playWithBeat(t)}>
                    <Play strokeWidth={1.5} /> Con el beat
                  </Button>
                  <Button variant="ghost" size="icon" asChild aria-label={`Descargar toma ${takes.length - i}`}>
                    <a href={t.url} download={`${track.title} - toma ${takes.length - i}.${t.ext}`}>
                      <Download strokeWidth={1.5} />
                    </a>
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => removeTake(t.id)} aria-label={`Borrar toma ${takes.length - i}`}>
                    <Trash2 strokeWidth={1.5} />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">Las tomas no se suben a ningún lado: quedan hasta que cierres la página. Descargá las que te sirvan.</p>
      </section>
    </div>
  );
}
