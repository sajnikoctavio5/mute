import { json, requestUser, supabaseAdmin } from "@/lib/server/admin";

/** Link de descarga (5 minutos) del archivo de venta de un beat que compraste. */
export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  const { tema, formato } = (await req.json().catch(() => ({}))) as { tema?: string; formato?: string };
  if (!tema || !/^[0-9a-f-]{36}$/i.test(tema) || (formato !== "mp3" && formato !== "wav"))
    return json({ error: "Pedido inválido." }, 400);

  const db = supabaseAdmin();
  const { data: bought } = await db
    .from("order_items")
    .select("id,orders!inner(buyer_id,status)")
    .eq("track_id", tema)
    .eq("format", formato)
    .eq("orders.buyer_id", user.id)
    .eq("orders.status", "approved")
    .limit(1);
  if (!bought?.length) return json({ error: "Este archivo se descarga después de comprarlo." }, 403);

  const { data: track } = await db.from("tracks").select("title,master_mp3_path,master_wav_path").eq("id", tema).maybeSingle();
  const path = formato === "mp3" ? track?.master_mp3_path : track?.master_wav_path;
  if (!track || !path) return json({ error: "El productor sacó este archivo. Escribile desde su perfil." }, 404);

  const { data, error } = await db.storage
    .from("masters")
    .createSignedUrl(path, 300, { download: `${track.title}.${formato}` });
  if (error) return json({ error: "No pudimos preparar la descarga. Intentá nuevamente." }, 500);
  return json({ url: data.signedUrl });
}
