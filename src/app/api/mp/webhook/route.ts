import { syncOrder } from "@/lib/server/mp";

/**
 * Aviso de Mercado Pago cuando cambia un pago. No se confía en el contenido:
 * con el id de la orden (va en la URL que armamos nosotros) se consulta el pago directo a Mercado Pago.
 */
export async function POST(req: Request) {
  const url = new URL(req.url);
  const orderId = url.searchParams.get("orden");
  const body = (await req.json().catch(() => ({}))) as { type?: string; topic?: string; data?: { id?: string | number } };
  const type = body.type ?? body.topic ?? url.searchParams.get("type") ?? url.searchParams.get("topic");
  const paymentId = String(body.data?.id ?? url.searchParams.get("data.id") ?? url.searchParams.get("id") ?? "");
  if (orderId && /^[0-9a-f-]{36}$/i.test(orderId) && type === "payment") {
    try {
      await syncOrder(orderId, paymentId || null);
    } catch (err) {
      console.error("[mp-webhook]", err instanceof Error ? err.message : "error");
      return new Response(null, { status: 500 });
    }
  }
  return new Response(null, { status: 200 });
}
