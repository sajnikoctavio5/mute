"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { textareaClass } from "@/components/forms/field";
import { ChipButton } from "@/components/mute/tag";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { sendReport, type ReportTarget } from "@/lib/actions";
import { friendlyError } from "@/lib/format";

const REASONS = ["Spam", "Robo de beat / no es suyo", "Ofensivo o discriminatorio", "Contenido sexual", "Otro"];

/** Denunciar un tema, posteo, perfil o comentario. Solo lo leen los admins. */
export function ReportDialog({
  target,
  open,
  onOpenChange,
}: {
  target: { type: ReportTarget; id: string } | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { session } = useAccountGate();
  const [reason, setReason] = useState<string | null>(null);
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!session || !target || !reason) return;
    setBusy(true);
    try {
      const text = detail.trim() ? `${reason}: ${detail.trim()}` : reason;
      await sendReport(session.user.id, target.type, target.id, text.slice(0, 500));
      toast.success("Gracias. Lo vamos a revisar.");
      onOpenChange(false);
      setReason(null);
      setDetail("");
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !busy && onOpenChange(o)}>
      <DialogContent className="max-w-[calc(100%-2rem)] gap-5 rounded-lg border-border bg-card p-5 sm:max-w-md">
        <DialogHeader className="text-left">
          <DialogTitle className="font-display-expanded text-xl">Denunciar</DialogTitle>
          <DialogDescription>¿Qué pasa? Nadie se entera de que fuiste vos.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-1.5">
          {REASONS.map((r) => (
            <ChipButton key={r} active={reason === r} onClick={() => setReason(r)}>
              {r}
            </ChipButton>
          ))}
        </div>
        <Textarea
          placeholder="Contanos más (opcional)"
          maxLength={400}
          value={detail}
          onChange={(e) => setDetail(e.target.value)}
          className={textareaClass}
          aria-label="Detalle"
        />
        <DialogFooter className="grid grid-cols-2 gap-2 sm:grid-cols-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancelar
          </Button>
          <Button variant="destructive" onClick={submit} disabled={busy || !reason}>
            {busy && <Loader2 className="animate-spin" />} Denunciar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
