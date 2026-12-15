"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { ChoiceWithOther } from "@/components/forms/choice-with-other";
import { Field, textareaClass } from "@/components/forms/field";
import { TrackPicker } from "@/components/forms/track-picker";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { createPost } from "@/lib/actions";
import { friendlyError, GENRES } from "@/lib/format";
import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";
import { kindIcon } from "@/components/mute/studio-icons";

const DRAFT_KEY = "mute:borrador-posteo";

type PostDraft = { kind: Post["kind"]; body: string; style: string | null };

function readPostDraft(): PostDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as PostDraft) : null;
  } catch {
    return null; // borrador roto o sin localStorage: se empieza de cero
  }
}

const KINDS: { value: Post["kind"]; label: string; hint: string; placeholder: string }[] = [
  { value: "cantante", label: "Busco cantante", hint: "Tengo el beat", placeholder: "Tengo un beat de drill oscuro a 142, busco alguien que le meta voz…" },
  { value: "beat", label: "Busco beat", hint: "Tengo la voz", placeholder: "Busco beat de RKT para un tema que ya tengo escrito…" },
  { value: "colab", label: "Colaboración", hint: "Armemos algo", placeholder: "Quiero armar un EP entre varios, sumate si…" },
  { value: "otro", label: "Otro", hint: "Lo que sea", placeholder: "Contá qué necesitás…" },
];

export default function PostearPage() {
  const router = useRouter();
  const { ready, me, session, requireAccount } = useAccountGate();
  // Si lo escribiste sin cuenta y después entraste, se recupera tal cual.
  const [draft] = useState(readPostDraft);
  const [kind, setKind] = useState<Post["kind"]>(draft?.kind ?? "cantante");
  const [body, setBody] = useState(draft?.body ?? "");
  const [style, setStyle] = useState<string | null>(draft?.style ?? null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (draft) toast.success("Recuperamos el posteo que dejaste escrito.");
  }, [draft]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return setError("Escribí qué buscás.");
    // Sin cuenta: el posteo queda guardado y recién ahí se pide la cuenta.
    if (!session || !me) {
      try {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ kind, body, style }));
      } catch {
        /* sin lugar: igual se pide la cuenta */
      }
      requireAccount("postear", undefined, "/postear");
      return;
    }
    setBusy(true);
    try {
      const id = await createPost({ user_id: session.user.id, body: body.trim(), kind, style: style?.trim() || null, track_id: trackId });
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* no pasa nada */
      }
      toast.success("Posteado en el tablón.");
      router.replace(`/tablon/${id}`);
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }

  if (!ready) return <ScreenSkeleton />;
  const current = KINDS.find((k) => k.value === kind)!;

  return (
    <>
      <TopBar back title="Postear" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Postear en el <span className="text-primary">tablón</span>
          </h1>
          <p className="text-lead text-muted-foreground">Contá qué buscás y te responden con temas o contacto.</p>
        </header>

        <form onSubmit={submit} className="flex flex-col gap-8" noValidate>
          <Field label="Tipo">
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de posteo">
              {KINDS.map((k) => (
                <button
                  key={k.value}
                  type="button"
                  role="radio"
                  aria-checked={kind === k.value}
                  onClick={() => setKind(k.value)}
                  className={cn(
                    "flex flex-col items-start gap-1 rounded-md border px-3 py-3 text-left transition-colors",
                    kind === k.value ? "border-primary bg-primary/10" : "border-border bg-card hover:border-wave",
                  )}
                >
                  <span className="flex items-center gap-2 text-sm font-semibold">
                    {(() => {
                      const Icon = kindIcon[k.value];
                      return <Icon className={cn("size-4", kind === k.value ? "text-primary" : "text-muted-foreground")} />;
                    })()}
                    {k.label}
                  </span>
                  <span className="text-xs text-muted-foreground">{k.hint}</span>
                </button>
              ))}
            </div>
          </Field>

          <Field label="Mensaje" htmlFor="body" error={error} hint={<span className="data">{body.length}/500</span>}>
            <Textarea
              id="body"
              maxLength={500}
              placeholder={current.placeholder}
              value={body}
              onChange={(e) => {
                setBody(e.target.value);
                setError(null);
              }}
              className={cn(textareaClass, "min-h-36")}
            />
          </Field>

          <Field label="Estilo" optional>
            <ChoiceWithOther label="Estilo" options={GENRES} value={style} onChange={setStyle} />
          </Field>

          {me && (
            <Field label="Tema adjunto" optional hint="Sumá uno de tus temas para que escuchen lo que hacés.">
              <TrackPicker value={trackId} onChange={setTrackId} />
            </Field>
          )}

          <Button type="submit" size="lg" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Publicar
          </Button>
        </form>
      </main>
    </>
  );
}
