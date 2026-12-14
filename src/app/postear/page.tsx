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

const KINDS: { value: Post["kind"]; label: string; hint: string; placeholder: string }[] = [
  { value: "cantante", label: "Busco cantante", hint: "Tengo el beat", placeholder: "Tengo un beat de drill oscuro a 142, busco alguien que le meta voz…" },
  { value: "beat", label: "Busco beat", hint: "Tengo la voz", placeholder: "Busco beat de RKT para un tema que ya tengo escrito…" },
  { value: "colab", label: "Colaboración", hint: "Armemos algo", placeholder: "Quiero armar un EP entre varios, sumate si…" },
  { value: "otro", label: "Otro", hint: "Lo que sea", placeholder: "Contá qué necesitás…" },
];

export default function PostearPage() {
  const router = useRouter();
  const { ready, me, session } = useAccountGate();
  const [kind, setKind] = useState<Post["kind"]>("cantante");
  const [body, setBody] = useState("");
  const [style, setStyle] = useState<string | null>(null);
  const [trackId, setTrackId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && !me) router.replace("/entrar");
  }, [ready, me, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!session) return;
    if (!body.trim()) return setError("Escribí qué buscás.");
    setBusy(true);
    try {
      const id = await createPost({ user_id: session.user.id, body: body.trim(), kind, style: style?.trim() || null, track_id: trackId });
      toast.success("Posteado en el tablón.");
      router.replace(`/tablon/${id}`);
    } catch (err) {
      toast.error(friendlyError(err));
      setBusy(false);
    }
  }

  if (!ready || !me) return <ScreenSkeleton />;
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

          <Field label="Tema adjunto" optional hint="Sumá uno de tus temas para que escuchen lo que hacés.">
            <TrackPicker value={trackId} onChange={setTrackId} />
          </Field>

          <Button type="submit" size="lg" disabled={busy}>
            {busy && <Loader2 className="animate-spin" />} Publicar
          </Button>
        </form>
      </main>
    </>
  );
}
