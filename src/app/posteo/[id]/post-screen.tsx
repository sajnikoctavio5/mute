"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { motion } from "framer-motion";
import { CheckCircle2, Flag, Loader2, MoreHorizontal, Music2, RotateCcw, Share2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { textareaClass } from "@/components/forms/field";
import { TrackPicker } from "@/components/forms/track-picker";
import { TopBar } from "@/components/layout/top-bar";
import { SectionHeader } from "@/components/mute/section-header";
import { ReportDialog } from "@/components/social/report-dialog";
import { kindLabel, PostCard } from "@/components/tracks/post-card";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { addPostReply, deletePost, deletePostReply, updatePost } from "@/lib/actions";
import { friendlyError, timeAgo } from "@/lib/format";
import { getPost, getPostReplies } from "@/lib/queries";
import { shareLink } from "@/lib/share";
import { removeOwnFile } from "@/lib/storage";
import type { PostReply } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

function ReplyItem({ r, canDelete, onDelete }: { r: PostReply; canDelete: boolean; onDelete: () => void }) {
  const name = r.author?.display_name || r.author?.username || "anónimo";
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3 border-b border-border pb-5 last:border-0">
      <Avatar className="size-9 rounded-sm">
        {r.author?.avatar_url && <AvatarImage src={r.author.avatar_url} alt="" className="rounded-sm object-cover" />}
        <AvatarFallback className="rounded-sm bg-elevated text-xs">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex items-baseline gap-2">
          {r.author && (
            <Link href={`/u/${r.author.username}`} className="truncate text-sm font-semibold hover:underline">
              @{r.author.username}
            </Link>
          )}
          <span className="data text-xs text-muted-foreground">{timeAgo(r.created_at)}</span>
        </div>
        <p className="text-sm leading-relaxed break-words whitespace-pre-line text-chip">{r.body}</p>
        {r.track && (
          <Link
            href={`/tema/${r.track.id}`}
            className="flex items-center gap-2 self-start rounded-sm bg-card px-2.5 py-1.5 text-sm text-chip hover:bg-elevated"
          >
            <Music2 className="size-3.5" strokeWidth={1.5} /> {r.track.title}
          </Link>
        )}
        {canDelete && (
          <button type="button" onClick={onDelete} className="inline-flex items-center gap-1 self-start text-xs text-muted-foreground hover:text-foreground">
            <Trash2 className="size-3.5" strokeWidth={1.5} /> Borrar
          </button>
        )}
      </div>
    </motion.div>
  );
}

export function PostScreen() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { requireAccount, session, me, isAdmin } = useAccountGate();
  const post = useAsync(() => getPost(id), [id]);
  const replies = useAsync(() => getPostReplies(id), [id]);
  const [body, setBody] = useState("");
  const [trackId, setTrackId] = useState<string | null>(null);
  const [composing, setComposing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);

  const p = post.data;
  const uid = session?.user.id;
  const isAuthor = !!uid && p?.user_id === uid;

  async function reply(e: FormEvent) {
    e.preventDefault();
    if (!uid || !body.trim()) return;
    setBusy(true);
    try {
      await addPostReply({ post_id: id, user_id: uid, body: body.trim(), track_id: trackId });
      setBody("");
      setTrackId(null);
      setComposing(false);
      toast.success(p?.kind === "otro" ? "Respuesta enviada" : "Te postulaste");
      replies.reload();
    } catch (err) {
      toast.error(friendlyError(err));
    } finally {
      setBusy(false);
    }
  }

  async function toggleClosed() {
    if (!p) return;
    try {
      await updatePost(p.id, { closed: !p.closed });
      post.setData((x) => (x ? { ...x, closed: !x.closed } : x));
      toast.success(p.closed ? "Lo reabriste" : "Marcado como resuelto. Bien ahí.");
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  async function removePost() {
    if (!p) return;
    try {
      await deletePost(p.id);
      const mine = p.user_id === uid;
      await Promise.allSettled((p.images ?? []).map((img) => removeOwnFile("covers", img, uid ?? "", !mine)));
      toast.success("Posteo borrado");
      router.replace("/");
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  async function removeReply(rid: string) {
    try {
      await deletePostReply(rid);
      replies.setData((list) => (list ?? []).filter((r) => r.id !== rid));
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  return (
    <>
      <TopBar
        back
        title="Posteo"
        right={
          p ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="-mx-2 text-chip" aria-label="Más opciones">
                  <MoreHorizontal strokeWidth={1.5} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <DropdownMenuItem onClick={() => shareLink(kindLabel[p.kind], `/posteo/${p.id}`)}>
                  <Share2 strokeWidth={1.5} /> Compartir
                </DropdownMenuItem>
                {isAuthor && p.kind !== "otro" && (
                  <DropdownMenuItem onClick={toggleClosed}>
                    {p.closed ? <RotateCcw strokeWidth={1.5} /> : <CheckCircle2 strokeWidth={1.5} />}
                    {p.closed ? "Reabrir" : "Marcar resuelto"}
                  </DropdownMenuItem>
                )}
                {(isAuthor || isAdmin) && (
                  <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                    <Trash2 strokeWidth={1.5} /> Borrar posteo
                  </DropdownMenuItem>
                )}
                {!isAuthor && (
                  <DropdownMenuItem variant="destructive" onClick={() => requireAccount("denunciar", () => setReportOpen(true))}>
                    <Flag strokeWidth={1.5} /> Denunciar
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <span className="size-10" />
          )
        }
      />

      <main className="mx-auto flex w-full max-w-3xl flex-col gap-section px-gutter pt-6 pb-10">
        {post.loading ? (
          <Skeleton className="h-56 rounded-lg bg-card" />
        ) : post.error ? (
          <ErrorState message={post.error} onRetry={post.reload} />
        ) : !p ? (
          <EmptyState
            title="Este posteo no existe o lo borraron."
            action={
              <Button variant="outline" asChild>
                <Link href="/">Ir a Inicio</Link>
              </Button>
            }
          />
        ) : (
          <>
            <section className="flex flex-col gap-5">
              <PostCard post={p} full />
              {isAuthor && (p.kind !== "otro" || p.closed) && (
                <Button variant="outline" onClick={toggleClosed}>
                  {p.closed ? <RotateCcw strokeWidth={1.5} /> : <CheckCircle2 strokeWidth={1.5} />}
                  {p.closed ? "Reabrir posteo" : "Ya encontré: marcar resuelto"}
                </Button>
              )}
            </section>

            <section id="respuestas" className="flex scroll-mt-20 flex-col gap-6">
              <SectionHeader
                label={replies.data ? `${replies.data.length} en total` : "Cargando"}
                title={p.kind === "otro" ? "Respuestas" : "Postulaciones"}
              />

              {!isAuthor &&
                (p.closed ? (
                  <p className="rounded-md bg-card px-4 py-3 text-sm text-muted-foreground">
                    Este posteo ya está resuelto: no recibe más respuestas.
                  </p>
                ) : composing && me ? (
                  <form onSubmit={reply} className="flex flex-col gap-3">
                    <Textarea
                      autoFocus
                      maxLength={500}
                      placeholder={p.kind === "otro" ? "¿Qué opinás?" : "Presentate y contá por qué te copa…"}
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                      className={textareaClass}
                      aria-label="Tu respuesta"
                    />
                    <TrackPicker value={trackId} onChange={setTrackId} />
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="ghost" onClick={() => setComposing(false)}>
                        Cancelar
                      </Button>
                      <Button type="submit" disabled={busy || !body.trim()}>
                        {busy && <Loader2 className="animate-spin" />} Enviar
                      </Button>
                    </div>
                  </form>
                ) : (
                  <Button size="lg" onClick={() => requireAccount("responder", () => setComposing(true))}>
                    {p.kind === "otro" ? "Responder" : "Postularme"}
                  </Button>
                ))}

              {replies.loading ? (
                <Skeleton className="h-20 bg-card" />
              ) : replies.error ? (
                <ErrorState message={replies.error} onRetry={replies.reload} />
              ) : !replies.data?.length ? (
                <EmptyState title="Todavía nadie respondió.">
                  {isAuthor ? "Compartilo para que lo vea más gente." : p.kind === "otro" ? "Arrancá vos la charla." : "Sé el primero: sumá un tema tuyo."}
                </EmptyState>
              ) : (
                <div className="flex flex-col gap-5">
                  {replies.data.map((r) => (
                    <ReplyItem
                      key={r.id}
                      r={r}
                      canDelete={!!uid && (r.user_id === uid || isAdmin)}
                      onDelete={() => void removeReply(r.id)}
                    />
                  ))}
                </div>
              )}
            </section>

            <ReportDialog target={{ type: "post", id: p.id }} open={reportOpen} onOpenChange={setReportOpen} />
            <ConfirmDialog
              open={deleteOpen}
              onOpenChange={setDeleteOpen}
              destructive
              title="¿Borrar el posteo?"
              description="Se borra con todas sus respuestas. No se puede deshacer."
              confirmLabel="Borrar"
              onConfirm={removePost}
            />
          </>
        )}
      </main>
    </>
  );
}
