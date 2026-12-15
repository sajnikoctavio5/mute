"use client";

import { supabase } from "@/lib/supabase";
import type { Format } from "@/lib/cart";

/** POST a una ruta /api propia con la sesión de Supabase. Si falla, tira el mensaje en castellano. */
async function post<T>(path: string, body: unknown = {}): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("Necesitás entrar a tu cuenta.");
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? "Algo falló. Intentá nuevamente.");
  return json;
}

/** Link para que el productor conecte su Mercado Pago. */
export const mpConnectUrl = () => post<{ url: string }>("/api/mp/connect").then((r) => r.url);

/** Arma el pago de lo que le comprás a un productor y devuelve el link de Mercado Pago. */
export const startCheckout = (sellerId: string) =>
  post<{ orderId: string; initPoint: string }>("/api/checkout", { productor: sellerId });

/** Confirma con Mercado Pago cómo quedó el pago de una orden tuya. */
export const syncOrder = (orderId: string, paymentId?: string | null) =>
  post<{ status: OrderStatus }>("/api/orders/sync", { orden: orderId, pago: paymentId ?? undefined }).then((r) => r.status);

/** Link de descarga (dura 5 minutos) de un archivo que compraste. */
export const purchaseDownloadUrl = (trackId: string, format: Format) =>
  post<{ url: string }>("/api/download", { tema: trackId, formato: format }).then((r) => r.url);

export type OrderStatus = "pending" | "in_process" | "approved" | "rejected" | "cancelled" | "refunded";

export type Order = {
  id: string;
  status: OrderStatus;
  total_ars: number;
  created_at: string;
  paid_at: string | null;
  seller: { username: string } | null;
  items: { track_id: string | null; format: Format; title: string; price_ars: number }[];
};

/** Mis compras (las órdenes donde soy comprador), la más nueva primero. */
export async function getMyOrders(uid: string) {
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id,status,total_ars,created_at,paid_at,seller:profiles!orders_seller_id_fkey(username),items:order_items(track_id,format,title,price_ars)",
    )
    .eq("buyer_id", uid)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as Order[];
}

/** ¿Tengo Mercado Pago conectado? */
export async function getMyMpConnection() {
  const { data, error } = await supabase.rpc("my_mp_connection");
  if (error) throw new Error(error.message);
  const row = (data as { connected: boolean; needs_reauth: boolean; connected_at: string }[] | null)?.[0];
  return row ? { connected: true, needsReauth: row.needs_reauth, connectedAt: row.connected_at } : null;
}

/** De estos productores, los que pueden cobrar. */
export async function sellersCanCharge(ids: string[]) {
  if (!ids.length) return new Set<string>();
  const { data, error } = await supabase.rpc("sellers_can_charge", { ids });
  if (error) return new Set<string>();
  return new Set((data as string[] | null) ?? []);
}
