"use client";

import { useState, useSyncExternalStore } from "react";
import { AudioLines, Download, Loader2, RotateCcw, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { usePlayer, type PlayerTrack } from "@/components/player/player-provider";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  STEMS_FULL,
  STEMS_LITE,
  forgetCrash,
  getStems,
  isMobile,
  lastCrash,
  restoreOriginal,
  separateStems,
  setAllGains,
  setStemGain,
  stemFile,
  subscribeStems,
  type StemName,
} from "@/lib/stems";
import { cn } from "@/lib/utils";

const cardClass = "flex flex-col gap-4 rounded-lg border border-border bg-card p-4 sm:p-5";

type Gains = Partial<Record<StemName, number>>;
const PRESETS_FULL: { label: string; gains: Gains }[] = [
  { label: "Sin voz", gains: { vocals: 0, drums: 1, bass: 1, other: 1 } },
  { label: "Solo voz", gains: { vocals: 1, drums: 0, bass: 0, other: 0 } },
  { label: "Solo batería", gains: { vocals: 0, drums: 1, bass: 0, other: 0 } },
  { label: "Sin batería", gains: { vocals: 1, drums: 0, bass: 1, other: 1 } },
];
const PRESETS_LITE: { label: string; gains: Gains }[] = [
  { label: "Sin voz", gains: { vocals: 0, instrumental: 1 } },
  { label: "Solo voz", gains: { vocals: 1, instrumental: 0 } },
  { label: "Voz más fuerte", gains: { vocals: 1.4, instrumental: 0.8 } },
];

const STAGE_TEXT: Record<string, string> = {
  decodificando: "Preparando el tema",
  motor: "Cargando el motor de IA",
  descargando: "Bajando el modelo de IA (solo la primera vez)",
  preparando: "Preparando la IA",
  separando: "Separando",
};

/** Separar el tema en voz, batería, bajo y resto, y armar tu propia mezcla. */
export function StemsCard({
  trackId,
  title,
  pt,
  canDownload,
  className,
}: {
  trackId: string;
  title: string;
  pt: PlayerTrack;
  canDownload: boolean;
  className?: string;
}) {
  const s = useSyncExternalStore(subscribeStems, getStems, getStems);
  const { current, play } = usePlayer();
  const { requireAccount } = useAccountGate();
  const [saving, setSaving] = useState<StemName | null>(null);
  // Si la última separación no terminó, es que el navegador cerró la página (casi siempre por memoria).
  const [crashed, setCrashed] = useState(() => (typeof window === "undefined" ? null : lastCrash()));
  const mine = s.trackId === trackId;
  const stage = mine ? s.stage : "idle";
  const working = stage in STAGE_TEXT;
  const ready = stage === "listo" || stage === "mezclando";
  const isCurrent = current?.id === trackId;
  // En el celu, versión liviana (voz + instrumental); en la compu, los 4 stems con la mejor calidad.
  const [phone] = useState(() => isMobile());
  // En el celu todavía cierra Safari: por ahora solo en la compu. Para seguir probando la versión liviana
  // en el celu, abrir cualquier página con ?stems=celu (queda guardado en ese celu; ?stems=no lo apaga).
  const [phoneTest] = useState(() => {
    if (typeof window === "undefined") return false;
    try {
      const q = new URLSearchParams(window.location.search).get("stems");
      if (q === "celu") localStorage.setItem("mute:stems-celu", "1");
      if (q === "no") localStorage.removeItem("mute:stems-celu");
      return localStorage.getItem("mute:stems-celu") === "1";
    } catch {
      return false;
    }
  });
  const lite = mine && ready ? s.lite : phone;
  const list = lite ? STEMS_LITE : STEMS_FULL;
  const presets = lite ? PRESETS_LITE : PRESETS_FULL;

  const start = async () => {
    setCrashed(null);
    forgetCrash();
    const ok = await separateStems(trackId, pt.audioUrl);
    if (ok) toast.success("¡Listo! Ya podés armar tu mezcla.");
  };

  // Para escuchar la mezcla, el tema tiene que estar sonando.
  const ensurePlaying = () => {
    if (!isCurrent) play(pt);
  };
  const changeGain = (name: StemName, gain: number) => {
    ensurePlaying();
    setStemGain(name, gain);
  };
  const preset = (gains: Gains) => {
    ensurePlaying();
    setAllGains(gains);
  };

  const download = (name: StemName, label: string) =>
    requireAccount("descargar", async () => {
      setSaving(name);
      try {
        const blob = await stemFile(name);
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${title} - ${label}.wav`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : "No se pudo descargar.");
      } finally {
        setSaving(null);
      }
    });

  const pct = Math.round(Math.max(0.03, mine ? s.progress : 0) * 100);

  if (phone && !phoneTest) {
    return (
      <section className={cn(cardClass, className)} aria-labelledby="p-stems">
        <h3 id="p-stems" className="flex items-center gap-2 font-semibold">
          <AudioLines className="size-4" strokeWidth={1.5} /> Separar stems
        </h3>
        <p className="text-sm text-muted-foreground">
          Por ahora separar en voz, batería, bajo y resto funciona solo en la compu: abrí este tema desde una compu con Chrome y
          lo vas a ver acá.
        </p>
      </section>
    );
  }

  return (
    <section className={cn(cardClass, className)} aria-labelledby="p-stems">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-0.5">
          <h3 id="p-stems" className="flex items-center gap-2 font-semibold">
            <AudioLines className="size-4" strokeWidth={1.5} /> Separar stems
          </h3>
          <span className="text-xs text-muted-foreground">
            {lite ? "Voz e instrumental" : "Voz, batería, bajo y resto"} · con IA, en tu dispositivo y gratis
          </span>
        </div>
        {ready && s.usingMix && (
          <Button variant="ghost" size="sm" onClick={() => restoreOriginal()}>
            <RotateCcw strokeWidth={1.5} /> Original
          </Button>
        )}
      </div>

      {!ready && !working && (
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            {lite
              ? "En el celu se separa en voz e instrumental, con una IA liviana que entra en la memoria del teléfono. La primera vez se baja (unos 67 MB, mejor con wifi) y queda guardada. En la compu separa en 4 stems con la mejor calidad."
              : "Apagá la voz para cantar arriba, quedate solo con la batería o bajá el bajo. La primera vez se baja el modelo de IA (unos 170 MB, mejor con wifi) y queda guardado."}
          </p>
          {crashed && (
            <p role="alert" className="rounded-md border border-dashed border-wave px-3 py-2.5 text-xs">
              La última vez la página se cerró mientras {(STAGE_TEXT[crashed] ?? "separaba").toLowerCase()}: el dispositivo se
              quedó sin memoria. Ya lo hice mucho más liviano. Cerrá otras pestañas y apps y probá de nuevo, o hacelo desde la
              compu.
            </p>
          )}
          <Button className="self-start" onClick={() => void start()}>
            <Sparkles strokeWidth={1.5} /> Separar stems
          </Button>
          {stage === "error" && (
            <p role="alert" className="text-xs text-destructive">
              {s.error ?? "No se pudo separar el tema."} Probá de nuevo o desde una compu con Chrome.
            </p>
          )}
        </div>
      )}

      {working && (
        <div className="flex flex-col gap-1.5" role="status" aria-live="polite">
          <div className="h-1.5 overflow-hidden rounded-full bg-elevated">
            <div className="h-full rounded-full bg-primary transition-[width] duration-500 ease-out" style={{ width: `${pct}%` }} />
          </div>
          <span className="data text-[11px] text-muted-foreground">
            {STAGE_TEXT[stage]}
            {(stage === "descargando" || stage === "separando") && ` · ${pct} %`}
            {stage === "separando" && " · podés seguir usando la página"}
          </span>
        </div>
      )}

      {ready && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            {presets.map((p) => (
              <Button key={p.label} variant="outline" size="sm" onClick={() => preset(p.gains)}>
                {p.label}
              </Button>
            ))}
          </div>

          <ul className="flex flex-col gap-3">
            {list.map(({ name, label }) => {
              const g = s.gains[name] ?? 1;
              return (
                <li key={name} className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => changeGain(name, g > 0 ? 0 : 1)}
                    aria-pressed={g > 0}
                    aria-label={g > 0 ? `Apagar ${label}` : `Prender ${label}`}
                    className={cn(
                      "w-24 shrink-0 rounded-md border px-2 py-2 text-left text-sm transition-colors",
                      g > 0 ? "border-primary bg-primary/10 font-semibold" : "border-border text-muted-foreground line-through",
                    )}
                  >
                    {label}
                  </button>
                  <Slider
                    className="flex-1"
                    min={0}
                    max={150}
                    step={5}
                    value={[Math.round(g * 100)]}
                    onValueChange={([v]) => changeGain(name, v / 100)}
                    aria-label={`Volumen de ${label}`}
                  />
                  <span className="data w-11 shrink-0 text-right text-xs text-muted-foreground">{Math.round(g * 100)} %</span>
                  {canDownload && (
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Descargar ${label}`}
                      disabled={saving !== null}
                      onClick={() => download(name, label)}
                    >
                      {saving === name ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Download strokeWidth={1.5} />}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>

          <p className="text-xs text-muted-foreground">
            {stage === "mezclando"
              ? "Armando tu mezcla…"
              : s.usingMix
                ? "Está sonando tu mezcla, con el tono, el tempo y el loop de arriba."
                : "Movés un control y el reproductor pasa a sonar tu mezcla."}
            {s.took && ` Separado en ${Math.round(s.took.seconds)} s.`}
            {!canDownload && " El dueño del tema no permite descargarlo."}
          </p>
        </div>
      )}
    </section>
  );
}
