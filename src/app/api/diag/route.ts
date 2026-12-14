/**
 * Registro de diagnóstico de la separación de stems (temporal).
 * El navegador manda cada paso y queda en los logs de Vercel con el prefijo [stems-diag].
 * Sirve para ver en qué paso se cierra Safari en el iPhone. No guarda nada en la base.
 */
export async function POST(request: Request) {
  const body = (await request.text().catch(() => "")).slice(0, 1500);
  console.log("[stems-diag]", body.replace(/\s+/g, " "));
  return new Response(null, { status: 204 });
}
