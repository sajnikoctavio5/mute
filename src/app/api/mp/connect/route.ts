import { json, requestUser } from "@/lib/server/admin";
import { startOAuth } from "@/lib/server/mp";

/** El productor pide conectar su Mercado Pago: devuelve el link de autorización (con state de un solo uso). */
export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  try {
    const url = await startOAuth(user.id, "/vender");
    return json({ url });
  } catch (err) {
    console.error("[mp-connect]", err instanceof Error ? err.message : "error");
    return json({ error: "No pudimos abrir Mercado Pago. Intentá nuevamente en un rato." }, 500);
  }
}
