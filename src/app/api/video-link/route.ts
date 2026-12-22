import { json } from "@/lib/server/admin";
import { isTikTokShortLink, parseVideoUrl } from "@/lib/video";

/**
  Resuelve un link corto de TikTok (vm.tiktok.com/…, vt.tiktok.com/…, tiktok.com/t/…), que es lo que
  da el botón Compartir del celu, al link completo del video. Solo sigue redirecciones dentro de tiktok.com.
*/
export async function POST(req: Request) {
  const { url } = (await req.json().catch(() => ({}))) as { url?: string };
  if (!url || typeof url !== "string" || url.length > 300 || !isTikTokShortLink(url)) return json({ error: "Link inválido." }, 400);

  let current = /^https?:\/\//i.test(url.trim()) ? url.trim() : `https://${url.trim()}`;
  for (let hop = 0; hop < 4; hop++) {
    const found = parseVideoUrl(current);
    if (found) return json({ url: found.watchUrl });
    let res: Response;
    try {
      res = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; MUTE/1.0)" },
        signal: AbortSignal.timeout(5000),
      });
    } catch {
      break;
    }
    const next = res.headers.get("location");
    if (!next) break;
    const resolved = new URL(next, current);
    const host = resolved.hostname.toLowerCase();
    if (resolved.protocol !== "https:" || !(host === "tiktok.com" || host.endsWith(".tiktok.com"))) break;
    current = resolved.toString();
  }
  const found = parseVideoUrl(current);
  if (found) return json({ url: found.watchUrl });
  return json({ error: "No pudimos abrir ese link de TikTok. Abrí el video en TikTok y copiá el link completo." }, 422);
}
