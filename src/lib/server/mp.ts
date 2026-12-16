import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { supabaseAdmin } from "@/lib/server/admin";

/*
  Mercado Pago, modo marketplace con Checkout Pro (split 1:1).
  - Cada productor conecta SU cuenta por OAuth: el pago le llega directo a él.
  - MUTE crea la preferencia con el token del productor y se queda con `marketplace_fee` (MP_FEE_PERCENT).
  - Precios, vendedor y comisión salen siempre de la base, nunca de lo que manda el navegador.
  - Los tokens se guardan cifrados (AES-256-GCM) y nunca salen del servidor.
*/

const API = "https://api.mercadopago.com";
const AUTH_URL = "https://auth.mercadopago.com/authorization";

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`config: falta ${name} en Vercel`);
  return v;
}

const appId = () => process.env.MP_APP_ID ?? env("MP_CLIENT_ID");
const clientSecret = () => process.env.MP_CLIENT_SECRET ?? env("MP_CLIENT_SECRET");
const redirectUri = () => process.env.MP_OAUTH_REDIRECT_URI ?? env("MP_OAUTH_REDIRECT_URI");

/* ---------------- Cifrado de tokens ---------------- */

function encryptionKey() {
  const key = Buffer.from(process.env.MP_TOKEN_ENCRYPTION_KEY ?? env("MP_TOKEN_ENCRYPTION_KEY"), "base64");
  if (key.length !== 32) throw new Error("config: MP_TOKEN_ENCRYPTION_KEY tiene que ser de 32 bytes en base64");
  return key;
}

/** Cifra un token: "iv.tag.datos" en base64. */
export function encryptToken(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), data].map((b) => b.toString("base64")).join(".");
}

export function decryptToken(sealed: string) {
  const [iv, tag, data] = sealed.split(".").map((p) => Buffer.from(p, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

/* ---------------- OAuth: conectar la cuenta del productor ---------------- */

/** Crea un `state` aleatorio de un solo uso, lo guarda atado al usuario y arma el link de autorización. */
export async function startOAuth(userId: string, returnTo: string) {
  const state = randomBytes(24).toString("base64url");
  const oauthStateStore = supabaseAdmin().from("mp_oauth_states");
  const { error } = await oauthStateStore.insert({ state, user_id: userId, return_to: returnTo });
  if (error) throw new Error(error.message);
  const url = new URL(AUTH_URL);
  url.searchParams.set("client_id", appId());
  url.searchParams.set("response_type", "code");
  url.searchParams.set("platform_id", "mp");
  url.searchParams.set("redirect_uri", redirectUri());
  url.searchParams.set("state", state);
  return url.toString();
}

/** Consume el `state` (lo borra) y devuelve de quién era. Vencido o usado = null. */
export async function consumeOAuthState(state: string) {
  const { data } = await supabaseAdmin()
    .from("mp_oauth_states")
    .delete()
    .eq("state", state)
    .select("user_id,return_to,expires_at")
    .maybeSingle();
  if (!data || new Date(data.expires_at).getTime() < Date.now()) return null;
  return data as { user_id: string; return_to: string | null };
}

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  expires_in: number;
  user_id: number;
  scope?: string;
};

async function tokenRequest(params: Record<string, string>) {
  const res = await fetch("https://api.mercadopago.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
    body: new URLSearchParams({ client_id: appId(), client_secret: clientSecret(), ...params }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`mp_oauth: ${res.status}`);
  return (await res.json()) as TokenResponse;
}

/** Guarda (o reemplaza) los dos tokens juntos, cifrados. */
async function saveSellerTokens(userId: string, t: TokenResponse) {
  const sellerRepository = supabaseAdmin().from("mp_sellers");
  const { error } = await sellerRepository.upsert({
    user_id: userId,
    mp_user_id: t.user_id,
    access_token_enc: encryptToken(t.access_token),
    refresh_token_enc: encryptToken(t.refresh_token),
    scope: t.scope ?? null,
    expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    needs_reauth: false,
    updated_at: new Date().toISOString(),
  });
  if (error) throw new Error(error.message);
}

/** Cambia el `code` de la vuelta de Mercado Pago por los tokens del productor. */
export async function finishOAuth(userId: string, code: string) {
  const t = await tokenRequest({ grant_type: "authorization_code", code, redirect_uri: redirectUri() });
  await saveSellerTokens(userId, t);
}

/**
 * Token vigente del productor. Si vence en menos de 7 días, lo renueva (y guarda el refresh nuevo).
 * Si la renovación falla, lo marca para reconectar y devuelve null: nunca se cobra con otra cuenta.
 */
export async function sellerAccessToken(userId: string) {
  const { data: seller } = await supabaseAdmin()
    .from("mp_sellers")
    .select("access_token_enc,refresh_token_enc,expires_at,needs_reauth")
    .eq("user_id", userId)
    .maybeSingle();
  if (!seller || seller.needs_reauth) return null;
  const expiresAt = new Date(seller.expires_at).getTime();
  if (expiresAt - Date.now() > 7 * 24 * 3600 * 1000) return decryptToken(seller.access_token_enc);
  try {
    const t = await tokenRequest({ grant_type: "refresh_token", refresh_token: decryptToken(seller.refresh_token_enc) });
    await saveSellerTokens(userId, t);
    return t.access_token;
  } catch {
    await supabaseAdmin().from("mp_sellers").update({ needs_reauth: true }).eq("user_id", userId);
    return null;
  }
}

/* ---------------- Cobro: órdenes y preferencias ---------------- */

/** Comisión de MUTE en pesos enteros (MP_FEE_PERCENT, 0 en la beta). Siempre menor al total. */
export function feeFor(total: number) {
  const pct = Number(process.env.MP_FEE_PERCENT ?? "0");
  const safePct = Number.isFinite(pct) && pct >= 0 && pct < 50 ? pct : 0;
  const fee = Math.floor((total * safePct) / 100);
  return Number.isFinite(fee) && fee >= 0 && fee < total ? fee : 0;
}

type CartRow = {
  track_id: string;
  format: "mp3" | "wav";
  track: { id: string; title: string; user_id: string; price_mp3_ars: number | null; price_wav_ars: number | null } | null;
};

/**
 * Arma la orden de un comprador para UN productor, con lo que hay en su carrito y los precios de la base.
 * Devuelve el link de pago de Mercado Pago (init_point).
 */
export async function createCheckout(buyer: { id: string; email?: string | null }, sellerId: string, origin: string) {
  const db = supabaseAdmin();
  const { data: cart, error } = await db
    .from("cart_items")
    .select("track_id,format,track:tracks!cart_items_track_id_fkey(id,title,user_id,price_mp3_ars,price_wav_ars)")
    .eq("user_id", buyer.id);
  if (error) throw new Error(error.message);

  const items = ((cart ?? []) as unknown as CartRow[])
    .filter((r) => r.track && r.track.user_id === sellerId && r.track.user_id !== buyer.id)
    .map((r) => ({
      track_id: r.track_id,
      format: r.format,
      title: r.track!.title,
      price_ars: r.format === "mp3" ? r.track!.price_mp3_ars : r.track!.price_wav_ars,
    }))
    .filter((i): i is typeof i & { price_ars: number } => i.price_ars != null && Number.isFinite(i.price_ars) && i.price_ars > 0);
  if (!items.length) throw new Error("checkout_empty");

  const sellerToken = await sellerAccessToken(sellerId);
  if (!sellerToken) throw new Error("checkout_seller_not_connected");

  const total = items.reduce((s, i) => s + i.price_ars, 0);
  const fee = feeFor(total);

  const { data: order, error: orderError } = await db
    .from("orders")
    .insert({ buyer_id: buyer.id, seller_id: sellerId, total_ars: total, fee_ars: fee })
    .select("id")
    .single();
  if (orderError) throw new Error(orderError.message);
  const { error: itemsError } = await db.from("order_items").insert(items.map((i) => ({ ...i, order_id: order.id })));
  if (itemsError) throw new Error(itemsError.message);

  const back = `${origin}/compras?orden=${order.id}`;
  const res = await fetch("https://api.mercadopago.com/checkout/preferences", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${sellerToken}`, "X-Idempotency-Key": order.id },
    body: JSON.stringify({
      items: items.map((i) => ({
        id: `${i.track_id}-${i.format}`,
        title: `${i.title} (${i.format.toUpperCase()}) · licencia no exclusiva`,
        quantity: 1,
        unit_price: i.price_ars,
        currency_id: "ARS",
      })),
      marketplace_fee: fee,
      // Todos los medios habilitados (tarjetas, dinero en cuenta, efectivo); hasta 12 cuotas si el banco las da.
      payment_methods: { excluded_payment_types: [], excluded_payment_methods: [], installments: 12 },
      external_reference: order.id,
      payer: buyer.email ? { email: buyer.email } : undefined,
      back_urls: { success: back, pending: back, failure: back },
      auto_return: "approved",
      notification_url: `${origin}/api/mp/webhook?orden=${order.id}`,
      statement_descriptor: "MUTE BEATS",
    }),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`mp_preference: ${res.status}`);
  const pref = (await res.json()) as { id: string; init_point: string };
  await db.from("orders").update({ mp_preference_id: pref.id }).eq("id", order.id);
  return { orderId: order.id as string, initPoint: pref.init_point };
}

type Payment = { id: number; status: string; external_reference: string | null; transaction_amount: number; currency_id: string };

const STATUS: Record<string, string> = {
  approved: "approved",
  authorized: "in_process",
  in_process: "in_process",
  in_mediation: "in_process",
  pending: "pending",
  rejected: "rejected",
  cancelled: "cancelled",
  refunded: "refunded",
  charged_back: "refunded",
};

/**
 * Pregunta a Mercado Pago cómo está el pago de una orden (con el token del vendedor) y actualiza la base.
 * No confía en lo que diga el aviso ni el navegador: lee el pago directo de Mercado Pago y chequea
 * que sea de esta orden y por el monto correcto.
 */
export async function syncOrder(orderId: string, paymentId?: string | null) {
  const db = supabaseAdmin();
  const { data: order } = await db
    .from("orders")
    .select("id,buyer_id,seller_id,status,total_ars")
    .eq("id", orderId)
    .maybeSingle();
  if (!order) return null;
  if (order.status === "approved" && !paymentId) return order.status as string;

  const token = await sellerAccessToken(order.seller_id);
  if (!token) return order.status as string;

  let payment: Payment | null = null;
  if (paymentId && /^\d+$/.test(paymentId)) {
    const res = await fetch(`${API}/v1/payments/${paymentId}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
    if (res.ok) payment = (await res.json()) as Payment;
  } else {
    const res = await fetch(`${API}/v1/payments/search?sort=date_created&criteria=desc&external_reference=${orderId}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    });
    if (res.ok) payment = ((await res.json()) as { results: Payment[] }).results?.[0] ?? null;
  }
  if (!payment || payment.external_reference !== orderId) return order.status as string;

  let status = STATUS[payment.status] ?? "pending";
  if (status === "approved" && (payment.currency_id !== "ARS" || Math.round(payment.transaction_amount) < order.total_ars)) {
    status = "rejected";
  }
  if (status === order.status) return status;

  const wasApproved = order.status === "approved";
  await db
    .from("orders")
    .update({
      status,
      mp_payment_id: String(payment.id),
      ...(status === "approved" && !wasApproved ? { paid_at: new Date().toISOString() } : {}),
    })
    .eq("id", orderId);

  if (status === "approved" && !wasApproved) {
    // Saca lo comprado del carrito y suma la venta a cada beat.
    const { data: items } = await db.from("order_items").select("track_id,format").eq("order_id", orderId);
    for (const it of items ?? []) {
      if (!it.track_id) continue;
      await db.from("cart_items").delete().eq("user_id", order.buyer_id).eq("track_id", it.track_id).eq("format", it.format);
      const { data: t } = await db.from("tracks").select("sales_count").eq("id", it.track_id).maybeSingle();
      if (t) await db.from("tracks").update({ sales_count: (t.sales_count ?? 0) + 1 }).eq("id", it.track_id);
    }
  }
  return status;
}

/** Origen público de la app (https://…) para armar las URLs de vuelta. */
export function originOf(req: Request) {
  const url = new URL(req.url);
  const host = req.headers.get("x-forwarded-host") ?? url.host;
  const proto = req.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${proto}://${host}`;
}
