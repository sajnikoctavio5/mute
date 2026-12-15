import { consumeOAuthState, finishOAuth } from "@/lib/server/mp";

/**
 * Vuelta de Mercado Pago después de que el productor autoriza a MUTE.
 * Valida el state (de un solo uso), cambia el code por los tokens y vuelve a /vender.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const back = (result: string) => Response.redirect(new URL(`/vender?mp=${result}`, url.origin), 303);

  if (url.searchParams.get("error")) return back("cancelado");
  const state = url.searchParams.get("state");
  const code = url.searchParams.get("code");
  if (!state || !code) return back("error");

  const owner = await consumeOAuthState(state);
  if (!owner) return back("vencido");
  try {
    await finishOAuth(owner.user_id, code);
    return back("conectado");
  } catch (err) {
    console.error("[mp-callback]", err instanceof Error ? err.message : "error");
    return back("error");
  }
}
