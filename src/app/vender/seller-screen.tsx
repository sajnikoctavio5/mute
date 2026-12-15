"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { getMyMpConnection, mpConnectUrl } from "@/lib/payments";
import { useAsync } from "@/lib/use-async";

const RESULT: Record<string, [ok: boolean, text: string]> = {
  conectado: [true, "Listo: tu Mercado Pago quedó conectado. Ya podés cobrar tus beats."],
  cancelado: [false, "Cancelaste la conexión con Mercado Pago."],
  vencido: [false, "El link venció. Tocá Conectar de nuevo."],
  error: [false, "No pudimos conectar tu Mercado Pago. Intentá nuevamente."],
};

/** Cobros: el productor conecta su cuenta de Mercado Pago (OAuth) para recibir la plata de sus ventas. */
export function SellerScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { ready, me } = useAccountGate();
  const conn = useAsync(() => (me ? getMyMpConnection() : Promise.resolve(null)), [me?.id]);
  const [redirecting, setRedirecting] = useState(false);

  useEffect(() => {
    if (ready && !me) router.replace("/entrar?next=/vender");
  }, [ready, me, router]);

  // Resultado de la vuelta de Mercado Pago (?mp=conectado…): se avisa una vez y se limpia la dirección.
  useEffect(() => {
    const r = RESULT[params.get("mp") ?? ""];
    if (!r) return;
    if (r[0]) toast.success(r[1]);
    else toast.error(r[1]);
    router.replace("/vender");
  }, [params, router]);

  async function connect() {
    setRedirecting(true);
    try {
      window.location.assign(await mpConnectUrl());
    } catch (err) {
      setRedirecting(false);
      toast.error(err instanceof Error ? err.message : "No pudimos abrir Mercado Pago. Intentá nuevamente.");
    }
  }

  if (!ready || !me) return <ScreenSkeleton />;

  const c = conn.data;
  const connected = !!c && !c.needsReauth;

  return (
    <>
      <TopBar back title="Cobros" right={<span className="size-10" />} />
      <main data-mp-marketplace-page="checkout-pro" className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Cobrá tus <span className="text-primary">beats</span>
          </h1>
          <p className="text-lead text-muted-foreground">
            Conectá tu cuenta de Mercado Pago y cada venta te llega directo a vos. MUTE no toca tu plata.
          </p>
        </header>

        {conn.loading && <div className="h-36 animate-pulse rounded-lg border border-border bg-card" aria-label="Cargando" />}
        {conn.error && <ErrorState message="No pudimos ver tu conexión. Intentá nuevamente." onRetry={conn.reload} />}

        {!conn.loading && !conn.error && (
          <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
            <div className="flex items-center justify-between gap-3">
              <span className="section-label text-muted-foreground">Mercado Pago</span>
              <span
                className={
                  connected
                    ? "data inline-flex items-center gap-1 rounded-xs border border-primary/50 px-2 py-0.5 text-[11px] text-primary"
                    : "data inline-flex items-center rounded-xs border border-wave px-2 py-0.5 text-[11px] text-muted-foreground"
                }
              >
                {connected ? (
                  <>
                    <Check className="size-3" strokeWidth={2} /> Conectado
                  </>
                ) : c?.needsReauth ? (
                  "Hay que reconectar"
                ) : (
                  "Sin conectar"
                )}
              </span>
            </div>

            <p className="text-sm text-muted-foreground">
              {connected
                ? "Tus beats pagos ya se pueden comprar. Cada compra se acredita en tu Mercado Pago, con sus costos de siempre."
                : c?.needsReauth
                  ? "Mercado Pago pidió que vuelvas a autorizar a MUTE. Hasta que lo hagas, tus beats no se pueden comprar."
                  : "Mientras no lo conectes, tus beats pagos se ven con su precio pero no se pueden comprar."}
            </p>

            <Button data-mp-marketplace-connect="oauth" onClick={() => void connect()} disabled={redirecting} variant={connected ? "outline" : "default"}>
              {redirecting ? (
                <>
                  <Loader2 className="animate-spin" strokeWidth={1.5} /> Abriendo Mercado Pago…
                </>
              ) : connected ? (
                "Cambiar de cuenta"
              ) : (
                "Conectar Mercado Pago"
              )}
            </Button>
          </section>
        )}

        <section className="flex flex-col gap-2 text-sm text-muted-foreground">
          <span className="section-label">Cómo funciona</span>
          <p>El comprador paga con Mercado Pago (tarjeta, dinero en cuenta o efectivo) y el archivo de venta se le habilita en Mis compras.</p>
          <p>Cada compra es una licencia no exclusiva: el beat sigue siendo tuyo y lo podés vender otra vez.</p>
        </section>
      </main>
    </>
  );
}
