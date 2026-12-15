import { json, requestUser } from "@/lib/server/admin";
import { createCheckout, originOf } from "@/lib/server/mp";

/**
 * Pagar lo del carrito de UN productor. El navegador solo dice a quién le compra:
 * los beats, los precios y la comisión salen de la base.
 */
export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  const { productor } = (await req.json().catch(() => ({}))) as { productor?: string };
  if (!productor || !/^[0-9a-f-]{36}$/i.test(productor)) return json({ error: "Falta el productor." }, 400);
  try {
    const { orderId, initPoint } = await createCheckout({ id: user.id, email: user.email }, productor, originOf(req));
    return json({ orderId, initPoint });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("checkout_empty")) return json({ error: "No hay nada a la venta de este productor en tu carrito." }, 400);
    if (msg.includes("checkout_seller_not_connected"))
      return json({ error: "Este productor todavía no conectó Mercado Pago, así que no puede cobrar." }, 409);
    console.error("[checkout]", msg.slice(0, 200));
    return json({ error: "No pudimos armar el pago. Intentá nuevamente en un rato." }, 500);
  }
}
