"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bug, Check, ExternalLink, Lightbulb, MessageCircle, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ConfirmDialog } from "@/components/forms/confirm-dialog";
import { TopBar } from "@/components/layout/top-bar";
import { Tag } from "@/components/mute/tag";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { deleteComment, deletePost } from "@/lib/actions";
import { friendlyError, timeAgo } from "@/lib/format";
import { removeOwnFile } from "@/lib/storage";
import { publicUrl, supabase } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

type Report = {
  id: string;
  target_type: "track" | "post" | "profile" | "comment" | "story";
  target_id: string;
  reason: string;
  created_at: string;
  reporter: { username: string } | null;
};

type Target = { label: string; href: string | null; gone?: boolean; images?: string[]; files?: { audio: string | null; cover: string | null; masters: (string | null)[] } };

type Feedback = {
  id: string;
  kind: "bug" | "idea" | "otro";
  body: string;
  page: string | null;
  device: string | null;
  created_at: string;
  author: { username: string } | null;
};

const TYPE_LABEL = { track: "Tema", post: "Posteo", profile: "Perfil", comment: "Comentario", story: "Historia" } as const;

async function loadReports() {
  const { data, error } = await supabase
    .from("reports")
    .select("id,target_type,target_id,reason,created_at,reporter:profiles!reports_reporter_id_fkey(username)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  const reports = (data ?? []) as unknown as Report[];

  // Datos de lo denunciado, para mostrar qué es y linkearlo.
  const ids = (t: Report["target_type"]) => [...new Set(reports.filter((r) => r.target_type === t).map((r) => r.target_id))];
  const [tracks, posts, profiles, comments, stories] = await Promise.all([
    ids("track").length ? supabase.from("tracks").select("id,title,audio_path,cover_path,master_mp3_path,master_wav_path").in("id", ids("track")) : null,
    ids("post").length ? supabase.from("posts").select("*").in("id", ids("post")) : null,
    ids("profile").length ? supabase.from("profiles").select("id,username").in("id", ids("profile")) : null,
    ids("comment").length ? supabase.from("comments").select("id,body,track_id").in("id", ids("comment")) : null,
    ids("story").length
      ? supabase
          .from("stories")
          .select("id,title,caption,audio_path,cover_path,author:profiles!stories_user_id_fkey(username),track:tracks!stories_track_id_fkey(title)")
          .in("id", ids("story"))
      : null,
  ]);
  const targets = new Map<string, Target>();
  for (const t of tracks?.data ?? [])
    targets.set(t.id, { label: t.title, href: `/tema/${t.id}`, files: { audio: t.audio_path, cover: t.cover_path, masters: [t.master_mp3_path, t.master_wav_path] } });
  for (const p of posts?.data ?? []) targets.set(p.id, { label: p.body.slice(0, 120), href: `/posteo/${p.id}`, images: p.images ?? [] });
  for (const p of profiles?.data ?? []) targets.set(p.id, { label: `@${p.username}`, href: `/u/${p.username}` });
  for (const c of comments?.data ?? []) targets.set(c.id, { label: c.body.slice(0, 120), href: `/tema/${c.track_id}` });
  type StoryRow = { id: string; title: string | null; caption: string | null; audio_path: string | null; cover_path: string | null; author: { username: string } | null; track: { title: string } | null };
  for (const s of (stories?.data ?? []) as unknown as StoryRow[])
    targets.set(s.id, {
      label: [s.track?.title ?? s.title, s.caption, `@${s.author?.username}`].filter(Boolean).join(" · ").slice(0, 160),
      href: publicUrl("audio", s.audio_path) ?? (s.author ? `/u/${s.author.username}` : null),
      files: { audio: s.audio_path, cover: s.cover_path, masters: [] },
    });
  return reports.map((r) => ({ ...r, target: targets.get(r.target_id) ?? { label: "Ya no existe (lo borraron)", href: null, gone: true } }));
}

async function loadFeedback() {
  const { data, error } = await supabase
    .from("feedback")
    .select("id,kind,body,page,device,created_at,author:profiles!feedback_user_id_fkey(username)")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as unknown as Feedback[];
}

const FB_ICON = { bug: Bug, idea: Lightbulb, otro: MessageCircle } as const;

export default function AdminPage() {
  const router = useRouter();
  const { ready, isAdmin, session } = useAccountGate();
  const reports = useAsync(() => (isAdmin ? loadReports() : Promise.resolve([])), [isAdmin]);
  const feedback = useAsync(() => (isAdmin ? loadFeedback() : Promise.resolve([])), [isAdmin]);
  const [toDelete, setToDelete] = useState<(Awaited<ReturnType<typeof loadReports>>)[number] | null>(null);

  useEffect(() => {
    if (ready && !isAdmin) router.replace("/");
  }, [ready, isAdmin, router]);

  async function dismissReport(id: string) {
    const { error } = await supabase.from("reports").delete().eq("id", id);
    if (error) return toast.error(friendlyError(error));
    reports.setData((list) => (list ?? []).filter((r) => r.id !== id));
    toast("Denuncia descartada.");
  }

  async function deleteTarget() {
    if (!toDelete || !session) return;
    const r = toDelete;
    try {
      if (r.target_type === "track") {
        const { error } = await supabase.from("tracks").delete().eq("id", r.target_id);
        if (error) throw error;
        await removeOwnFile("audio", r.target.files?.audio, session.user.id, true);
        await removeOwnFile("covers", r.target.files?.cover, session.user.id, true);
        for (const m of r.target.files?.masters ?? []) await removeOwnFile("masters", m, session.user.id, true);
      } else if (r.target_type === "post") {
        await deletePost(r.target_id);
        for (const img of r.target.images ?? []) await removeOwnFile("covers", img, session.user.id, true);
      }
      else if (r.target_type === "comment") await deleteComment(r.target_id);
      else if (r.target_type === "story") {
        const { error } = await supabase.from("stories").delete().eq("id", r.target_id);
        if (error) throw error;
        await removeOwnFile("audio", r.target.files?.audio, session.user.id, true);
        await removeOwnFile("covers", r.target.files?.cover, session.user.id, true);
      }
      // Se borran también las denuncias de ese mismo contenido.
      await supabase.from("reports").delete().eq("target_id", r.target_id);
      reports.setData((list) => (list ?? []).filter((x) => x.target_id !== r.target_id));
      toast.success("Contenido borrado");
    } catch (err) {
      toast.error(friendlyError(err));
    }
  }

  async function dismissFeedback(id: string) {
    const { error } = await supabase.from("feedback").delete().eq("id", id);
    if (error) return toast.error(friendlyError(error));
    feedback.setData((list) => (list ?? []).filter((f) => f.id !== id));
  }

  if (!ready || !isAdmin) return <ScreenSkeleton />;

  return (
    <>
      <TopBar back title="Admin" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-6 pb-10">
        <h1 className="font-heading text-title">
          Panel admin
        </h1>

        <Tabs defaultValue="reports" className="gap-6">
          <TabsList className="grid h-11 w-full grid-cols-2 rounded-md bg-card p-1">
            <TabsTrigger value="reports" className="rounded-sm data-[state=active]:bg-elevated">
              Denuncias <span className="data ml-1.5 text-xs text-muted-foreground">{reports.data?.length ?? "…"}</span>
            </TabsTrigger>
            <TabsTrigger value="feedback" className="rounded-sm data-[state=active]:bg-elevated">
              Feedback <span className="data ml-1.5 text-xs text-muted-foreground">{feedback.data?.length ?? "…"}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="reports" className="flex flex-col gap-3">
            {reports.loading ? (
              <Skeleton className="h-32 bg-card" />
            ) : reports.error ? (
              <ErrorState message={reports.error} onRetry={reports.reload} />
            ) : !reports.data?.length ? (
              <EmptyState title="Sin denuncias. La escena se porta bien." />
            ) : (
              reports.data.map((r) => (
                <article key={r.id} className="flex flex-col gap-3 rounded-lg bg-card p-4">
                  <div className="flex items-center justify-between gap-3">
                    <Tag>{TYPE_LABEL[r.target_type]}</Tag>
                    <span className="data text-xs text-muted-foreground">{timeAgo(r.created_at)}</span>
                  </div>
                  <p className="font-medium break-words">{r.reason}</p>
                  <div className="flex flex-col gap-1 text-sm text-muted-foreground">
                    <span className="break-words">
                      Sobre:{" "}
                      {r.target.href ? (
                        <Link href={r.target.href} className="inline-flex items-center gap-1 text-chip underline-offset-4 hover:underline">
                          {r.target.label} <ExternalLink className="size-3" strokeWidth={1.5} />
                        </Link>
                      ) : (
                        <span className="text-chip">{r.target.label}</span>
                      )}
                    </span>
                    <span>Denunció: {r.reporter ? `@${r.reporter.username}` : "—"}</span>
                  </div>
                  <div className="flex gap-2 border-t border-border pt-3">
                    <Button variant="outline" size="sm" onClick={() => void dismissReport(r.id)}>
                      <Check strokeWidth={1.5} /> Descartar
                    </Button>
                    {!r.target.gone && r.target_type !== "profile" && (
                      <Button variant="destructive" size="sm" onClick={() => setToDelete(r)}>
                        <Trash2 strokeWidth={1.5} /> Borrar contenido
                      </Button>
                    )}
                  </div>
                </article>
              ))
            )}
            <p className="text-xs text-muted-foreground">
              Suspender perfiles todavía no está disponible (queda para la fase 2).
            </p>
          </TabsContent>

          <TabsContent value="feedback" className="flex flex-col gap-3">
            {feedback.loading ? (
              <Skeleton className="h-32 bg-card" />
            ) : feedback.error ? (
              <ErrorState message={feedback.error} onRetry={feedback.reload} />
            ) : !feedback.data?.length ? (
              <EmptyState title="Todavía no llegó feedback." />
            ) : (
              feedback.data.map((f) => {
                const Icon = FB_ICON[f.kind];
                return (
                  <article key={f.id} className="flex flex-col gap-3 rounded-lg bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="section-label flex items-center gap-1.5 text-chip">
                        <Icon className="size-3.5" strokeWidth={1.5} /> {f.kind === "bug" ? "Error" : f.kind === "idea" ? "Idea" : "Otro"}
                      </span>
                      <span className="data text-xs text-muted-foreground">{timeAgo(f.created_at)}</span>
                    </div>
                    <p className="break-words whitespace-pre-line">{f.body}</p>
                    <div className="data flex flex-col gap-0.5 text-xs text-muted-foreground">
                      <span>{f.author ? `@${f.author.username}` : "Sin cuenta"}{f.page ? ` · desde ${f.page}` : ""}</span>
                      {f.device && <span>{f.device}</span>}
                    </div>
                    <Button variant="ghost" size="sm" className="self-start" onClick={() => void dismissFeedback(f.id)}>
                      <Check strokeWidth={1.5} /> Leído, archivar
                    </Button>
                  </article>
                );
              })
            )}
          </TabsContent>
        </Tabs>
      </main>

      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title="¿Borrar este contenido?"
        description={toDelete ? `${TYPE_LABEL[toDelete.target_type]}: “${toDelete.target.label}”. No se puede deshacer.` : ""}
        confirmLabel="Borrar"
        onConfirm={deleteTarget}
      />
    </>
  );
}
