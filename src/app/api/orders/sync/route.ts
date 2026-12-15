import { json, requestUser, supabaseAdmin } from "@/lib/server/admin";
import { syncOrder } from "@/lib/server/mp";

/** Al volver de Mercado Pago, el comprador pide confirmar el pago de SU orden. */
export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  const { orden, pago } = (await req.json().catch(() => ({}))) as { orden?: string; pago?: string };
  if (!orden || !/^[0-9a-f-]{36}$/i.test(orden)) return json({ error: "Falta la orden." }, 400);
  const { data: order } = await supabaseAdmin().from("orders").select("buyer_id").eq("id", orden).maybeSingle();
  if (!order || order.buyer_id !== user.id) return json({ error: "Esa compra no es tuya." }, 404);
  try {
    const status = await syncOrder(orden, pago ?? null);
    return json({ status });
  } catch (err) {
    console.error("[orders-sync]", err instanceof Error ? err.message : "error");
    return json({ error: "No pudimos confirmar el pago. Intentá nuevamente en un rato." }, 500);
  }
}
