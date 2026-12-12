"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { Field, inputClass } from "@/components/forms/field";
import { TopBar } from "@/components/layout/top-bar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { friendlyError } from "@/lib/format";
import { supabase } from "@/lib/supabase";

/** Nueva contraseña: se llega desde el link del mail "Recuperar contraseña" (o logueado, para cambiarla). */
export default function ClavePage() {
  const router = useRouter();
  const { session, ready } = useAccountGate();
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 6) return setError("La contraseña tiene que tener al menos 6 caracteres.");
    if (password !== repeat) return setError("Las dos contraseñas no coinciden.");
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) return setError(friendlyError(error));
    toast.success("Listo, ya tenés contraseña nueva.");
    router.replace("/");
  }

  return (
    <>
      <TopBar back right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-md flex-col gap-8 px-gutter pt-6 pb-10">
        <h1 className="font-display-expanded text-title">
          Contraseña <span className="text-primary">nueva</span>
        </h1>

        {!ready ? (
          <Skeleton className="h-48 w-full bg-card" />
        ) : !session ? (
          <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
            <p className="text-muted-foreground">
              El link venció o ya se usó. Pedí uno nuevo desde “Me olvidé la contraseña”.
            </p>
            <Button asChild variant="outline">
              <Link href="/entrar">Ir a entrar</Link>
            </Button>
          </section>
        ) : (
          <form onSubmit={submit} className="flex flex-col gap-5" noValidate>
            <Field label="Contraseña nueva" htmlFor="new-password" hint="Mínimo 6 caracteres.">
              <Input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputClass}
              />
            </Field>
            <Field label="Repetila" htmlFor="repeat-password">
              <Input
                id="repeat-password"
                type="password"
                autoComplete="new-password"
                value={repeat}
                onChange={(e) => setRepeat(e.target.value)}
                className={inputClass}
              />
            </Field>
            {error && (
              <p role="alert" className="rounded-md border border-destructive/40 px-4 py-3 text-sm text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" size="lg" disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Guardar contraseña
            </Button>
          </form>
        )}
      </main>
    </>
  );
}
