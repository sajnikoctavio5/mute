"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { EmptyState, ErrorState, TrackCardSkeleton } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import type { Format } from "@/lib/cart";
import { formatPrice, timeAgo } from "@/lib/format";
import { getMyOrders, purchaseDownloadUrl, syncOrder, type OrderStatus } from "@/lib/payments";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const STATUS_LABEL: Record<OrderStatus, string> = {
  approved: "Pagado",
  pending: "Esperando el pago",
  in_process: "Procesando",
  rejected: "Rechazado",
  cancelled: "Cancelado",
  refunded: "Devuelto",
};

/** Mis compras: lo que pagaste, con la descarga de cada archivo. También recibe la vuelta de Mercado Pago. */
export function PurchasesScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { ready, me, session } = useAccountGate();
  const uid = session?.user.id;
  const orders = useAsync(() => (uid ? getMyOrders(uid) : Promise.resolve([])), [uid]);
  const [confirming, setConfirming] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const handled = useRef(false);

  useEffect(() => {
    if (ready && !me) router.replace("/entrar?next=/compras");
  }, [ready, me, router]);

  // Vuelta de Mercado Pago: /compras?orden=…&payment_id=…  → se confirma el pago contra Mercado Pago.
  useEffect(() => {
    const orderId = params.get("orden");
    if (!uid || !orderId || handled.current) return;
    handled.current = true;
    setConfirming(true);
    void syncOrder(orderId, params.get("payment_id") ?? params.get("collection_id"))
      .then((status) => {
        if (status === "approved") toast.success("¡Pago aprobado! Ya podés descargar tus archivos.");
        else if (status === "pending" || status === "in_process")
          toast("Tu pago está en proceso. Cuando Mercado Pago lo apruebe, la descarga aparece acá.");
        else toast.error("El pago no se completó. Podés intentar nuevamente desde el carrito.");
      })
      .catch((err) => toast.error(err instanceof Error ? err.message : "No pudimos confirmar el pago."))
      .finally(() => {
        setConfirming(false);
        orders.reload();
        router.replace("/compras");
      });
  }, [uid, params, orders, router]);

  async function download(trackId: string, format: Format) {
    const key = `${trackId}-${format}`;
    setDownloading(key);
    try {
      window.location.assign(await purchaseDownloadUrl(trackId, format));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No pudimos preparar la descarga.");
    } finally {
      setDownloading(null);
    }
  }

  if (!ready || !me) return <ScreenSkeleton />;

  const list = orders.data ?? [];
  const empty = !orders.loading && !orders.error && list.length === 0;

  return (
    <>
      <TopBar back title="Mis compras" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-display-expanded text-title">
            Mis <span className="text-primary">compras</span>
          </h1>
          <p className="text-lead text-muted-foreground">Tus beats comprados. Los descargás cuando quieras.</p>
        </header>

        {confirming && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-3 text-sm">
            <Loader2 className="size-4 animate-spin text-primary" strokeWidth={1.5} /> Procesando tu pago con Mercado Pago…
          </div>
        )}

        {orders.loading && <TrackCardSkeleton />}
        {orders.error && <ErrorState message="No pudimos cargar tus compras. Intentá nuevamente." onRetry={orders.reload} />}

        {empty && (
          <EmptyState
            title="Todavía no compraste nada"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/">Ir a escuchar beats</Link>
              </Button>
            }
          >
            Cuando pagues un beat, el archivo aparece acá.
          </EmptyState>
        )}

        {list.map((o) => (
          <section key={o.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-sm text-muted-foreground">
                A{" "}
                {o.seller ? (
                  <Link href={`/u/${o.seller.username}`} className="font-medium text-chip hover:underline">
                    @{o.seller.username}
                  </Link>
                ) : (
                  "un productor"
                )}{" "}
                · <span className="data">{timeAgo(o.paid_at ?? o.created_at)}</span>
              </span>
              <span
                className={cn(
                  "data rounded-xs border px-2 py-0.5 text-[11px]",
                  o.status === "approved" ? "border-primary/50 text-primary" : "border-wave text-muted-foreground",
                )}
              >
                {STATUS_LABEL[o.status]}
              </span>
            </div>
            <ul className="flex flex-col divide-y divide-border">
              {o.items.map((it) => {
                const key = `${it.track_id}-${it.format}`;
                return (
                  <li key={key} className="flex items-center gap-3 py-3">
                    <span className="data flex h-8 w-11 shrink-0 items-center justify-center rounded-xs border border-wave text-[11px] text-chip">
                      {it.format.toUpperCase()}
                    </span>
                    <div className="flex min-w-0 flex-1 flex-col">
                      {it.track_id ? (
                        <Link href={`/tema/${it.track_id}`} className="truncate text-sm font-medium hover:underline">
                          {it.title}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-medium">{it.title}</span>
                      )}
                      <span className="data text-xs text-muted-foreground">{formatPrice(it.price_ars)}</span>
                    </div>
                    {o.status === "approved" && it.track_id && (
                      <Button size="sm" variant="outline" disabled={downloading === key} onClick={() => void download(it.track_id!, it.format)}>
                        {downloading === key ? <Loader2 className="animate-spin" strokeWidth={1.5} /> : <Download strokeWidth={1.5} />}
                        Descargar
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        <p className="text-xs text-muted-foreground">
          Cada compra es una licencia no exclusiva: podés usar el beat en tu tema, nombrando al productor.
        </p>
      </main>
    </>
  );
}
