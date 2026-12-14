"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { Loader2, Mail } from "lucide-react";
import { toast } from "sonner";

import { readNext, useAccountGate } from "@/components/auth/account-gate";
import { Field, inputClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { friendlyError } from "@/lib/format";
import { supabase } from "@/lib/supabase";
import { cn } from "@/lib/utils";

type Mode = "entrar" | "crear" | "recuperar";

export default function EntrarPage() {
  const router = useRouter();
  const { session, me, ready } = useAccountGate();
  // /entrar?modo=crear abre directo en "Crear cuenta".
  const [mode, setMode] = useState<Mode>(() =>
    typeof window !== "undefined" && new URLSearchParams(window.location.search).get("modo") === "crear" ? "crear" : "entrar",
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "google" | "form" | "resend">(null);
  const [error, setError] = useState<string | null>(null);
  /** Después de crear la cuenta: hay que confirmar el mail. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [needsConfirm, setNeedsConfirm] = useState(false);

  // Si ya entraste, no tiene sentido estar acá: volvés adonde estabas (ej. a publicar tu tema).
  useEffect(() => {
    if (!ready || !session) return;
    const next = readNext();
    if (me) router.replace(next ?? `/u/${me.username}`);
    else router.replace(next ? `/perfil/completar?next=${encodeURIComponent(next)}` : "/perfil/completar");
  }, [ready, session, me, router]);

  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const nextParam = () => {
    const next = readNext();
    return next ? `?next=${encodeURIComponent(next)}` : "";
  };

  async function google() {
    setError(null);
    setBusy("google");
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${origin}${readNext() ?? "/"}` },
    });
    if (error) {
      setError(friendlyError(error));
      setBusy(null);
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNeedsConfirm(false);
    const mail = email.trim().toLowerCase();
    if (!mail) return setError("Escribí tu mail.");
    setBusy("form");
    try {
      if (mode === "recuperar") {
        const { error } = await supabase.auth.resetPasswordForEmail(mail, { redirectTo: `${origin}/clave` });
        if (error) throw error;
        setSentTo(mail);
      } else if (mode === "crear") {
        if (password.length < 6) throw new Error("Password should be at least 6 characters");
        const { data, error } = await supabase.auth.signUp({
          email: mail,
          password,
          options: { emailRedirectTo: `${origin}/perfil/completar${nextParam()}` },
        });
        if (error) throw error;
        // Supabase no avisa si el mail ya existía: en ese caso devuelve un usuario sin identidades.
        if (data.user && data.user.identities?.length === 0) throw new Error("already registered");
        if (!data.session) setSentTo(mail);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
        if (error) {
          if (/Email not confirmed/i.test(error.message)) setNeedsConfirm(true);
          throw error;
        }
        toast.success("¡Hola de nuevo!");
      }
    } catch (err) {
      setError(friendlyError(err));
    } finally {
      setBusy(null);
    }
  }

  async function resend() {
    const mail = (sentTo ?? email).trim().toLowerCase();
    if (!mail) return;
    setBusy("resend");
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: mail,
      options: { emailRedirectTo: `${origin}/perfil/completar${nextParam()}` },
    });
    setBusy(null);
    if (error) toast.error(friendlyError(error));
    else toast.success("Te lo mandamos de nuevo. Revisá también el spam.");
  }

  const titles: Record<Mode, [string, string]> = {
    entrar: ["Entrá a", "MUTE"],
    crear: ["Creá tu", "cuenta"],
    recuperar: ["Recuperá tu", "clave"],
  };

  return (
    <>
      <TopBar back right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-md flex-col gap-8 px-gutter pt-6 pb-10">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            {titles[mode][0]} <span className="text-primary">{titles[mode][1]}</span>
          </h1>
          <p className="text-lead text-muted-foreground">
            {mode === "recuperar"
              ? "Te mandamos un link para que elijas una contraseña nueva."
              : "Gratis. Escuchar no necesita cuenta; subir, comentar y seguir sí."}
          </p>
        </header>

        {sentTo ? (
          <section className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5">
            <Mail className="size-6 text-primary" strokeWidth={1.5} />
            <div className="flex flex-col gap-2">
              <h2 className="text-subtitle font-semibold">Revisá tu mail</h2>
              <p className="text-muted-foreground">
                Mandamos un link a <span className="data text-foreground">{sentTo}</span>.{" "}
                {mode === "recuperar"
                  ? "Abrilo desde este celu para elegir la contraseña nueva."
                  : "Tocalo para confirmar tu cuenta y después armá tu perfil."}{" "}
                Si no aparece, mirá en spam.
              </p>
            </div>
            <div className="flex flex-col gap-2">
              {mode === "crear" && (
                <Button variant="outline" onClick={resend} disabled={busy !== null}>
                  {busy === "resend" && <Loader2 className="animate-spin" />} Reenviar mail
                </Button>
              )}
              <Button
                variant="ghost"
                onClick={() => {
                  setSentTo(null);
                  setMode("entrar");
                }}
              >
                Volver a entrar
              </Button>
            </div>
          </section>
        ) : (
          <>
            {mode !== "recuperar" && (
              <>
                <Button variant="secondary" size="lg" onClick={google} disabled={busy !== null}>
                  {busy === "google" ? <Loader2 className="animate-spin" /> : <GoogleIcon />}
                  Seguir con Google
                </Button>
                <div className="flex items-center gap-3" aria-hidden>
                  <span className="h-px flex-1 bg-border" />
                  <span className="section-label">o con tu mail</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              </>
            )}

            {mode !== "recuperar" && (
              <div role="tablist" aria-label="Tengo cuenta o soy nuevo" className="grid grid-cols-2 rounded-md border border-border p-1">
                {(["entrar", "crear"] as const).map((m) => (
                  <button
                    key={m}
                    role="tab"
                    type="button"
                    aria-selected={mode === m}
                    onClick={() => {
                      setMode(m);
                      setError(null);
                    }}
                    className={cn(
                      "h-9 rounded-sm text-sm font-medium transition-colors",
                      mode === m ? "bg-elevated text-foreground" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {m === "entrar" ? "Ya tengo cuenta" : "Soy nuevo"}
                  </button>
                ))}
              </div>
            )}

            <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
              <Field label="Mail" htmlFor="email">
                <Input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="vos@mail.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                />
              </Field>
              {mode !== "recuperar" && (
                <Field
                  label="Contraseña"
                  htmlFor="password"
                  hint={mode === "crear" ? "Mínimo 6 caracteres." : undefined}
                >
                  <Input
                    id="password"
                    type="password"
                    autoComplete={mode === "crear" ? "new-password" : "current-password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={inputClass}
                  />
                </Field>
              )}

              {error && (
                <div role="alert" className="flex flex-col gap-2 rounded-md border border-destructive/40 px-4 py-3 text-sm">
                  <span className="text-destructive">{error}</span>
                  {needsConfirm && (
                    <button type="button" onClick={resend} className="self-start font-medium text-foreground underline underline-offset-4">
                      Reenviar el mail de confirmación
                    </button>
                  )}
                </div>
              )}

              <Button type="submit" size="lg" disabled={busy !== null}>
                {busy === "form" && <Loader2 className="animate-spin" />}
                {mode === "entrar" ? "Entrar" : mode === "crear" ? "Crear cuenta" : "Mandarme el link"}
              </Button>

              {mode === "entrar" && (
                <button
                  type="button"
                  onClick={() => {
                    setMode("recuperar");
                    setError(null);
                  }}
                  className="self-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Me olvidé la contraseña
                </button>
              )}
              {mode === "recuperar" && (
                <button
                  type="button"
                  onClick={() => setMode("entrar")}
                  className="self-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
                >
                  Volver
                </button>
              )}
            </form>
          </>
        )}

        <p className="text-center text-xs text-muted-foreground">
          Al entrar aceptás los{" "}
          <Link href="/legal" className="underline underline-offset-4 hover:text-foreground">
            términos y la privacidad
          </Link>
          .
        </p>
      </main>
    </>
  );
}

/** Logo de Google (la "G" de cuatro colores). */
function GoogleIcon() {
  return (
    <svg viewBox="0 0 48 48" aria-hidden className="size-[18px]">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
