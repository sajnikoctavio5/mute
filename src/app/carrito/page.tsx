"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { Cover } from "@/components/tracks/cover";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { EmptyState, ErrorState, TrackCardSkeleton } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { getCart, itemPrice, removeFromCart, type CartItem } from "@/lib/cart";
import { formatPrice, friendlyError } from "@/lib/format";
import { sellersCanCharge, startCheckout } from "@/lib/payments";
import { publicUrl } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

type Group = { sellerId: string; username: string; items: CartItem[]; subtotal: number };

/**
 * Carrito. Mercado Pago cobra un pago por productor, así que se agrupa por quién vende:
 * cada grupo tiene su subtotal y su botón de pagar.
 */
export default function CarritoPage() {
  const router = useRouter();
  const { ready, me, session } = useAccountGate();
  const uid = session?.user.id;
  const cart = useAsync(() => (uid ? getCart(uid) : Promise.resolve([] as CartItem[])), [uid]);

  useEffect(() => {
    if (ready && !me) router.replace("/entrar");
  }, [ready, me, router]);

  const { groups, gone, total } = useMemo(() => {
    const map = new Map<string, Group>();
    const gone: CartItem[] = [];
    for (const item of cart.data ?? []) {
      const price = itemPrice(item);
      if (!item.track || price == null) {
        gone.push(item);
        continue;
      }
      const key = item.track.user_id;
      const g = map.get(key) ?? { sellerId: key, username: item.track.profile?.username ?? "productor", items: [], subtotal: 0 };
      g.items.push(item);
      g.subtotal += price;
      map.set(key, g);
    }
    const groups = [...map.values()];
    return { groups, gone, total: groups.reduce((s, g) => s + g.subtotal, 0) };
  }, [cart.data]);

  const sellerIds = groups.map((g) => g.sellerId).sort().join(",");
  const canCharge = useAsync(() => sellersCanCharge(sellerIds ? sellerIds.split(",") : []), [sellerIds]);
  const [paying, setPaying] = useState<string | null>(null);

  /** Arma el pago de un productor en el servidor (precios de la base) y abre Mercado Pago. */
  async function pay(sellerId: string) {
    setPaying(sellerId);
    try {
      const { initPoint } = await startCheckout(sellerId);
      window.location.assign(initPoint);
    } catch (err) {
      setPaying(null);
      toast.error(err instanceof Error ? err.message : "No pudimos armar el pago. Intentá nuevamente.");
    }
  }

  async function remove(item: CartItem) {
    if (!uid) return;
    cart.setData((list) => (list ?? []).filter((x) => !(x.track_id === item.track_id && x.format === item.format)));
    try {
      await removeFromCart(uid, item.track_id, item.format);
    } catch (err) {
      cart.reload();
      toast.error(friendlyError(err));
    }
  }

  if (!ready || !me) return <ScreenSkeleton />;

  const empty = !cart.loading && !cart.error && groups.length === 0 && gone.length === 0;

  return (
    <>
      <TopBar back title="Carrito" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        <header className="flex flex-col gap-3">
          <h1 className="font-heading text-title">Tu carrito</h1>
          <p className="text-lead text-muted-foreground">Lo que elegiste para comprar. Se paga por productor, con Mercado Pago: tarjeta de crédito o débito,
            dinero en cuenta o efectivo en Rapipago y Pago Fácil.
          </p>
        </header>

        {cart.loading && <TrackCardSkeleton />}
        {cart.error && <ErrorState message={cart.error} onRetry={cart.reload} />}

        {empty && (
          <EmptyState
            title="Tu carrito está vacío"
            action={
              <Button asChild variant="outline" size="sm">
                <Link href="/">Ir a escuchar beats</Link>
              </Button>
            }
          >
            Cuando un beat te guste, tocá Agregar al carrito en el MP3 o el WAV y aparece acá.
          </EmptyState>
        )}

        <AnimatePresence initial={false}>
          {groups.map((g) => (
            <motion.section
              key={g.sellerId}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex flex-col gap-3 border-t border-border pt-4"
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className="section-label text-muted-foreground">Le comprás a</span>
                <Link href={`/u/${g.username}`} className="truncate text-sm font-medium text-chip hover:underline">
                  @{g.username}
                </Link>
              </div>

              <ul className="flex flex-col divide-y divide-border">
                <AnimatePresence initial={false}>
                  {g.items.map((item) => (
                    <motion.li
                      key={`${item.track_id}-${item.format}`}
                      layout
                      exit={{ opacity: 0, height: 0 }}
                      className="flex items-center gap-3 py-3"
                    >
                      <Link href={`/tema/${item.track_id}`} className="shrink-0">
                        <Cover src={publicUrl("covers", item.track?.cover_path)} alt="" className="size-14 rounded-sm" iconSize="size-5" />
                      </Link>
                      <div className="flex min-w-0 flex-1 flex-col gap-1">
                        <Link href={`/tema/${item.track_id}`} className="truncate text-sm font-medium hover:underline">
                          {item.track?.title}
                        </Link>
                        <span className="data inline-flex w-fit items-center rounded-xs border border-wave px-1.5 py-0.5 text-[10px] text-chip">
                          {item.format.toUpperCase()}
                        </span>
                      </div>
                      <span className="data text-sm font-medium">{formatPrice(itemPrice(item) ?? 0)}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Sacar ${item.track?.title} (${item.format.toUpperCase()})`}
                        onClick={() => void remove(item)}
                      >
                        <Trash2 strokeWidth={1.5} />
                      </Button>
                    </motion.li>
                  ))}
                </AnimatePresence>
              </ul>

              <div className="flex items-center justify-between border-t border-border pt-3">
                <span className="text-sm text-muted-foreground">Subtotal</span>
                <span className="data text-base font-semibold">{formatPrice(g.subtotal)}</span>
              </div>
              {canCharge.data && !canCharge.data.has(g.sellerId) ? (
                <p className="rounded-md border border-dashed border-wave px-3 py-2.5 text-sm text-muted-foreground">
                  @{g.username} todavía no conectó Mercado Pago, así que por ahora no puede cobrar. Escribile desde su perfil.
                </p>
              ) : (
                <Button
                  data-mp-marketplace-checkout="checkout-pro"
                  disabled={paying !== null || canCharge.loading}
                  onClick={() => void pay(g.sellerId)}
                >
                  {paying === g.sellerId ? (
                    <>
                      <Loader2 className="animate-spin" strokeWidth={1.5} /> Abriendo Mercado Pago…
                    </>
                  ) : (
                    <>
                      Pagar <span className="data">{formatPrice(g.subtotal)}</span> con Mercado Pago
                    </>
                  )}
                </Button>
              )}
            </motion.section>
          ))}
        </AnimatePresence>

        {gone.length > 0 && (
          <section className="flex flex-col gap-3 border-t border-dashed border-wave pt-4">
            <span className="section-label text-muted-foreground">Ya no están a la venta</span>
            <ul className="flex flex-col gap-2">
              {gone.map((item) => (
                <li key={`${item.track_id}-${item.format}`} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate text-muted-foreground">
                    {item.track?.title ?? "Beat borrado"} · {item.format.toUpperCase()}
                  </span>
                  <Button type="button" variant="ghost" size="sm" onClick={() => void remove(item)}>
                    Sacar
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {groups.length > 1 && (
          <div className="flex items-center justify-between border-t border-border pt-4">
            <span className="text-sm text-muted-foreground">Total ({groups.length} productores)</span>
            <span className="data text-lg font-semibold">{formatPrice(total)}</span>
          </div>
        )}
      </main>
    </>
  );
}
