"use client";

import { useState } from "react";
import { Copy, CornerDownLeft, RotateCcw, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ChipButton } from "@/components/mute/tag";
import { Button } from "@/components/ui/button";
import { askLyrics, type LyricContext } from "@/lib/ia";
import { LYRIC_LIMITS, LYRIC_MODES, type LyricMode } from "@/lib/ia-prompts";

/**
 * Ayuda con IA para escribir la letra (Gemini, desde el servidor).
 * Lee lo que ya escribiste y los datos del beat; la respuesta se puede sumar a la letra o copiar.
 */
export function LyricsAi({
  lyrics,
  context,
  onInsert,
  onClose,
}: {
  lyrics: string;
  context: LyricContext;
  onInsert: (text: string) => void;
  onClose: () => void;
}) {
  const { requireAccount } = useAccountGate();
  const [mode, setMode] = useState<LyricMode>("seguir");
  const [pedido, setPedido] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);

  const ask = () =>
    requireAccount("ia", async () => {
      setBusy(true);
      try {
        setAnswer(await askLyrics(mode, lyrics, pedido, context));
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "La IA no respondió. Intentá de nuevo.");
      } finally {
        setBusy(false);
      }
    });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(answer ?? "");
      toast.success("Copiado");
    } catch {
      toast.error("No se pudo copiar");
    }
  };

  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-background p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="section-label">Ayuda IA</span>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Cerrar ayuda IA" onClick={onClose}>
          <X strokeWidth={1.5} />
        </Button>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Qué querés que haga">
        {(Object.keys(LYRIC_MODES) as LyricMode[]).map((m) => (
          <ChipButton key={m} active={mode === m} onClick={() => setMode(m)} title={LYRIC_MODES[m].hint}>
            {LYRIC_MODES[m].label}
          </ChipButton>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">{LYRIC_MODES[mode].hint}. Usa tu letra y los datos del beat.</p>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!busy) ask();
        }}
      >
        <input
          value={pedido}
          onChange={(e) => setPedido(e.target.value.slice(0, LYRIC_LIMITS.pedido))}
          placeholder={mode === "rimas" ? "Palabra (opcional)" : "Pedido (opcional): ej. que hable del barrio"}
          aria-label="Pedido para la IA"
          className="h-10 min-w-0 flex-1 rounded-md border border-border bg-card px-3 text-sm outline-none focus-visible:border-primary/60"
        />
        <Button type="submit" disabled={busy} className="h-10">
          {busy ? "Pensando…" : "Pedir"}
        </Button>
      </form>

      {answer && (
        <div className="flex flex-col gap-2 border-t border-border pt-3">
          <p className="data whitespace-pre-wrap text-[13px] leading-6 text-foreground">{answer}</p>
          <div className="flex flex-wrap gap-2">
            {(mode === "seguir" || mode === "ideas") && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  onInsert(answer);
                  toast.success("Sumado a la letra");
                }}
              >
                <CornerDownLeft strokeWidth={1.5} /> Sumar a la letra
              </Button>
            )}
            <Button type="button" variant="outline" size="sm" onClick={() => void copy()}>
              <Copy strokeWidth={1.5} /> Copiar
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={ask} disabled={busy}>
              <RotateCcw strokeWidth={1.5} /> Otra
            </Button>
          </div>
        </div>
      )}
      <p className="text-[11px] text-muted-foreground">Es una ayuda: la letra es tuya. Revisala y cambiala a tu manera.</p>
    </div>
  );
}
