"use client";

import { useState, type FormEvent } from "react";
import { Bug, Lightbulb, Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { Field, textareaClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { friendlyError } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

const KINDS = [
  { value: "bug", label: "Algo no anda", icon: Bug, placeholder: "¿Qué estabas haciendo y qué pasó? Ej.: toqué Subir y se quedó cargando." },
  { value: "idea", label: "Tengo una idea", icon: Lightbulb, placeholder: "¿Qué te gustaría que tenga MUTE?" },
  { value: "otro", label: "Otra cosa", icon: MessageCircle, placeholder: "Contanos." },
] as const;

/** Resumen corto del dispositivo (sin datos personales): ayuda a reproducir errores. */
function deviceInfo() {
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua) ? "Android" : /iPhone|iPad/i.test(ua) ? "iOS" : /Windows/i.test(ua) ? "Windows" : /Mac/i.test(ua) ? "Mac" : "Otro";
  const browser = /Edg\//.test(ua) ? "Edge" : /Chrome\//.test(ua) ? "Chrome" : /Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "Otro";
  const pwa = window.matchMedia("(display-mode: standalone)").matches ? " · app instalada" : "";
  return `${os} · ${browser} · ${window.innerWidth}x${window.innerHeight}${pwa}`;
}

export default function BetaPage() {
  const { session } = useAccountGate();
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("bug");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    const { error } = await supabase.from("feedback").insert({
      user_id: session?.user.id ?? null,
      kind,
      body: body.trim(),
      page: document.referrer ? new URL(document.referrer).pathname.slice(0, 200) : null,
      device: deviceInfo(),
    });
    setBusy(false);
    if (error) return toast.error(friendlyError(error));
    setSent(true);
    setBody("");
  }

  const current = KINDS.find((k) => k.value === kind)!;

  return (
    <>
      <TopBar back title="Beta" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <span className="section-label text-primary">Versión beta</span>
          <h1 className="font-display-expanded text-title">
            Ayudanos a <span className="text-primary">afinarla</span>
          </h1>
          <p className="text-lead text-muted-foreground">
            MUTE recién arranca. Si algo falla o se te ocurre algo, contanos: lo leemos todo.
          </p>
        </header>

        {sent ? (
          <section className="flex flex-col items-start gap-4 rounded-lg border border-border bg-card p-5">
            <h2 className="text-subtitle font-semibold">¡Gracias! Nos llegó.</h2>
            <p className="text-muted-foreground">Cada mensaje nos ayuda a mejorar la app para toda la escena.</p>
            <Button variant="outline" onClick={() => setSent(false)}>
              Mandar otro
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
            <Field label="¿Qué querés contarnos?">
              <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tipo">
                {KINDS.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={kind === value}
                    onClick={() => setKind(value)}
                    className={cn(
                      "flex flex-col items-start gap-2 rounded-md border px-3 py-3 text-left text-sm font-medium transition-colors",
                      kind === value ? "border-primary bg-primary/10" : "border-border bg-card hover:border-wave",
                    )}
                  >
                    <Icon className={cn("size-4", kind === value ? "text-primary" : "text-muted-foreground")} strokeWidth={1.5} />
                    {label}
                  </button>
                ))}
              </div>
            </Field>
            <Field label="Mensaje" htmlFor="fb-body" hint={<span className="data">{body.length}/2000</span>}>
              <Textarea
                id="fb-body"
                maxLength={2000}
                placeholder={current.placeholder}
                value={body}
                onChange={(e) => setBody(e.target.value)}
                className={cn(textareaClass, "min-h-40")}
              />
            </Field>
            <p className="text-xs text-muted-foreground">
              Junto con el mensaje mandamos qué celu y navegador usás (no tu ubicación ni tus datos), para poder reproducir el error.
            </p>
            <Button type="submit" size="lg" disabled={busy || !body.trim()}>
              {busy && <Loader2 className="animate-spin" />} Mandar
            </Button>
          </form>
        )}
      </main>
    </>
  );
}
