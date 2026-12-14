import { AYUDA_LIMITES, type AyudaMensaje } from "@/lib/ayuda-ia";

/**
 * Ayuda con IA. Recibe la charla y devuelve la respuesta de a pedacitos (texto plano).
 * Todavía no está conectada a Claude: falta instalar el paquete oficial de Anthropic
 * y cargar ANTHROPIC_API_KEY en Vercel.
 */
export async function POST(request: Request) {
  const messages = limpiar(await request.json().catch(() => null));
  if (!messages) return new Response("Mensaje no válido", { status: 400 });
  return new Response("La ayuda con IA todavía no está prendida.", { status: 503 });
}

/** Valida y recorta lo que manda el navegador. */
function limpiar(body: unknown): AyudaMensaje[] | null {
  const raw = (body as { messages?: unknown } | null)?.messages;
  if (!Array.isArray(raw)) return null;
  const out: AyudaMensaje[] = [];
  for (const m of raw.slice(-AYUDA_LIMITES.maxMensajes)) {
    const role = (m as AyudaMensaje)?.role;
    const content = (m as AyudaMensaje)?.content;
    if ((role !== "user" && role !== "assistant") || typeof content !== "string" || !content.trim()) return null;
    out.push({ role, content: content.slice(0, AYUDA_LIMITES.maxLargo) });
  }
  // La charla tiene que empezar y terminar con un mensaje de la persona.
  while (out.length && out[0].role !== "user") out.shift();
  if (!out.length || out[out.length - 1].role !== "user") return null;
  return out;
}
