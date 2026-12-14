"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Flag, Loader2, MapPin, MessageSquare, Reply, SlidersHorizontal, Trash2, X } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { textareaClass } from "@/components/forms/field";
import { ReportDialog } from "@/components/social/report-dialog";
import { usePlayerTime } from "@/components/player/player-provider";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { TimeChip } from "@/components/tracks/wave-marks";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { addComment, deleteComment } from "@/lib/actions";
import { formatTime, friendlyError, timeAgo } from "@/lib/format";
import { commentMarksAvailable } from "@/lib/queries";
import type { Comment } from "@/lib/types";
import { cn } from "@/lib/utils";

const FB = [
  { key: "fb_mix", label: "Mezcla" },
  { key: "fb_melody", label: "Melodía" },
  { key: "fb_drums", label: "Drums" },
] as const;
type FbKey = (typeof FB)[number]["key"];

function Feedback({ c }: { c: Comment }) {
  const items = FB.map(({ key, label }) => [label, c[key]] as const).filter(([, v]) => v != null);
  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map(([label, v]) => (
        <span key={label} className="data inline-flex items-center gap-1.5 rounded-xs border border-wave px-2 py-1 text-[11px] text-chip">
          <span className="text-muted-foreground uppercase">{label}</span> {v}/5
        </span>
      ))}
    </div>
  );
}

/** Puntaje 1–5 de un aspecto: cinco casilleros tipo medidor. */
function MeterInput({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="section-label w-20">{label}</span>
      <div className="flex flex-1 gap-1" role="radiogroup" aria-label={`${label} de 1 a 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={value === n}
            aria-label={`${n}`}
            onClick={() => onChange(value === n ? null : n)}
            className={cn(
              "data h-8 flex-1 rounded-xs border text-xs transition-colors",
              value != null && n <= value
                ? "border-primary bg-primary text-white"
                : "border-wave text-muted-foreground hover:border-muted-foreground",
            )}
          >
            {n}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Botón para atar el comentario al segundo que está sonando ("en 0:42…"). */
function MarkPicker({ value, onChange, isCurrent }: { value: number | null; onChange: (v: number | null) => void; isCurrent: boolean }) {
  const { time } = usePlayerTime();
  if (value != null) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
        <MapPin className="size-3.5 text-primary" strokeWidth={1.5} /> Marcado en
        <span className="data rounded-xs border border-primary/70 px-1.5 py-0.5 text-[11px] text-primary">{formatTime(value)}</span>
        <button type="button" onClick={() => onChange(null)} aria-label="Sacar la marca" className="text-muted-foreground hover:text-foreground">
          <X className="size-3.5" strokeWidth={1.5} />
        </button>
      </span>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={!isCurrent}
      onClick={() => onChange(Math.round(time * 100) / 100)}
      title={isCurrent ? undefined : "Dale play al tema y marcá el segundo que querés comentar"}
    >
      <MapPin strokeWidth={1.5} /> {isCurrent ? `Marcar en ${formatTime(time)}` : "Dale play para marcar un segundo"}
    </Button>
  );
}

function Composer({
  trackId,
  parentId,
  autoFocus,
  isCurrent = false,
  onDone,
  onCancel,
}: {
  trackId: string;
  parentId?: string;
  autoFocus?: boolean;
  /** true si este tema es el que está sonando (para poder marcar el segundo). */
  isCurrent?: boolean;
  onDone: () => void;
  onCancel?: () => void;
}) {
  const { session } = useAccountGate();
  const [body, setBody] = useState("");
  const [mark, setMark] = useState<number | null>(null);
  const [showFb, setShowFb] = useState(false);
  const [fb, setFb] = useState<Record<FbKey, number | null>>({ fb_mix: null, fb_melody: null, fb_drums: null });
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!session || !body.trim()) return;
    setBusy(true);
    try {
      await addComment({
        track_id: trackId,
        user_id: session.user.id,
        body: body.trim(),
        parent_id: parentId ?? null,
        ...(parentId ? {} : { ...fb, at_seconds: mark }),
      });
      setBody("");
      setMark(null);
      setFb({ fb_mix: null, fb_melody: null, fb_drums: null });
      setShowFb(false);
      onDone();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className={cn("flex flex-col gap-3", parentId && "ml-11")}>
      <Textarea
        autoFocus={autoFocus}
        maxLength={500}
        placeholder={parentId ? "Respondé…" : "Tu feedback: qué funciona, qué cambiarías…"}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={cn(textareaClass, parentId && "min-h-20")}
        aria-label={parentId ? "Respuesta" : "Comentario"}
      />
      {!parentId && commentMarksAvailable() && <MarkPicker value={mark} onChange={setMark} isCurrent={isCurrent} />}
      <AnimatePresence initial={false}>
        {showFb && !parentId && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="flex flex-col gap-2.5 rounded-md border border-border bg-card p-3">
              {FB.map(({ key, label }) => (
                <MeterInput key={key} label={label} value={fb[key]} onChange={(v) => setFb((s) => ({ ...s, [key]: v }))} />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <div className="flex items-center justify-between gap-2">
        {!parentId ? (
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowFb((s) => !s)} aria-expanded={showFb}>
            <SlidersHorizontal strokeWidth={1.5} /> {showFb ? "Sin puntaje" : "Puntuar mezcla, melodía, drums"}
          </Button>
        ) : (
          <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
            Cancelar
          </Button>
        )}
        <div className="flex items-center gap-3">
          <span className="data text-[11px] text-muted-foreground">{body.length}/500</span>
          <Button type="submit" size="sm" disabled={busy || !body.trim()}>
            {busy && <Loader2 className="animate-spin" />} {parentId ? "Responder" : "Comentar"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function CommentItem({
  c,
  reply,
  canDelete,
  highlight,
  onReply,
  onDelete,
  onReport,
  onSeek,
}: {
  c: Comment;
  reply?: boolean;
  canDelete: boolean;
  highlight?: boolean;
  onReply?: () => void;
  onDelete: () => void;
  onReport: () => void;
  onSeek?: (seconds: number) => void;
}) {
  const name = c.author?.display_name || c.author?.username || "anónimo";
  const action = "inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground";
  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      id={`c-${c.id}`}
      className={cn(
        "flex scroll-mt-28 gap-3 rounded-md transition-colors duration-700",
        reply && "ml-11",
        highlight && "bg-elevated outline outline-8 outline-elevated",
      )}
    >
      <Avatar className="size-8 rounded-sm">
        {c.author?.avatar_url && <AvatarImage src={c.author.avatar_url} alt="" className="rounded-sm object-cover" />}
        <AvatarFallback className="rounded-sm bg-elevated text-xs">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline gap-2">
          {c.author ? (
            <Link href={`/u/${c.author.username}`} className="truncate text-sm font-semibold hover:underline">
              @{c.author.username}
            </Link>
          ) : (
            <span className="text-sm font-semibold">{name}</span>
          )}
          {c.at_seconds != null && <TimeChip seconds={c.at_seconds} onClick={() => onSeek?.(c.at_seconds as number)} />}
          <span className="data text-[11px] text-muted-foreground">{timeAgo(c.created_at)}</span>
        </div>
        <p className="text-[15px] leading-relaxed break-words whitespace-pre-line text-chip">{c.body}</p>
        <Feedback c={c} />
        <div className="flex items-center gap-4 pt-0.5">
          {onReply && (
            <button type="button" className={action} onClick={onReply}>
              <Reply className="size-3.5" strokeWidth={1.5} /> Responder
            </button>
          )}
          {canDelete ? (
            <button type="button" className={action} onClick={onDelete}>
              <Trash2 className="size-3.5" strokeWidth={1.5} /> Borrar
            </button>
          ) : (
            <button type="button" className={action} onClick={onReport}>
              <Flag className="size-3.5" strokeWidth={1.5} /> Denunciar
            </button>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export type CommentsState = {
  data: Comment[] | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  setData: (update: (prev: Comment[] | null) => Comment[] | null) => void;
};

/**
 * Comentarios del tema, con respuestas (1 nivel), puntaje de feedback y el segundo marcado en la onda.
 * La lista la carga la pantalla del tema (así la comparte con las marcas de la onda).
 */
export function Comments({
  trackId,
  list,
  isCurrent,
  highlightId,
  onSeek,
}: {
  trackId: string;
  list: CommentsState;
  isCurrent: boolean;
  highlightId?: string | null;
  onSeek: (seconds: number) => void;
}) {
  const { requireAccount, session, me, isAdmin } = useAccountGate();
  const { data, loading, error, reload, setData } = list;
  const [composing, setComposing] = useState(false);
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reportId, setReportId] = useState<string | null>(null);

  const top = (data ?? []).filter((c) => !c.parent_id);
  const replies = (id: string) => (data ?? []).filter((c) => c.parent_id === id);
  const uid = session?.user.id;

  async function remove(id: string) {
    const before = data;
    setData((list) => (list ?? []).filter((c) => c.id !== id && c.parent_id !== id));
    try {
      await deleteComment(id);
      toast.success("Comentario borrado.");
    } catch (err) {
      setData(() => before);
      toast.error(friendlyError(err));
    }
  }

  const itemProps = (c: Comment) => ({
    highlight: highlightId === c.id,
    onSeek,
    canDelete: !!uid && (c.user_id === uid || isAdmin),
    onDelete: () => void remove(c.id),
    onReport: () => requireAccount("denunciar", () => setReportId(c.id)),
  });

  return (
    <div className="flex flex-col gap-6">
      {composing && me ? (
        <Composer trackId={trackId} autoFocus isCurrent={isCurrent} onDone={reload} />
      ) : (
        <button
          type="button"
          onClick={() => requireAccount("comentar", () => setComposing(true))}
          className="flex h-12 items-center gap-3 rounded-md border border-border bg-card px-4 text-left text-sm text-muted-foreground transition-colors hover:border-wave"
        >
          <MessageSquare className="size-4" strokeWidth={1.5} />
          Dejá tu feedback: mezcla, melodía, drums…
        </button>
      )}

      {loading ? (
        <div className="flex flex-col gap-4">
          {[0, 1].map((i) => (
            <Skeleton key={i} className="h-16 bg-card" />
          ))}
        </div>
      ) : error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : top.length === 0 ? (
        <EmptyState title="Sin comentarios todavía.">Tirá el primer feedback, que al productor le sirve.</EmptyState>
      ) : (
        <div className="flex flex-col gap-6">
          {top.map((c) => (
            <div key={c.id} className="flex flex-col gap-4 border-b border-border pb-6 last:border-0">
              <CommentItem
                c={c}
                {...itemProps(c)}
                onReply={() => requireAccount("comentar", () => setReplyTo(replyTo === c.id ? null : c.id))}
              />
              {replies(c.id).map((r) => (
                <CommentItem key={r.id} c={r} reply {...itemProps(r)} />
              ))}
              {replyTo === c.id && (
                <Composer
                  trackId={trackId}
                  parentId={c.id}
                  autoFocus
                  onCancel={() => setReplyTo(null)}
                  onDone={() => {
                    setReplyTo(null);
                    reload();
                  }}
                />
              )}
            </div>
          ))}
        </div>
      )}

      <ReportDialog
        target={reportId ? { type: "comment", id: reportId } : null}
        open={reportId !== null}
        onOpenChange={(o) => !o && setReportId(null)}
      />
    </div>
  );
}
