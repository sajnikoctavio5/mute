import { json, requestUser } from "@/lib/server/admin";
import { takeAiQuota, AI_DAILY_LIMIT } from "@/lib/server/ai-limit";
import { gemini, GeminiError, geminiReady } from "@/lib/server/gemini";
import { GENRES, MOODS } from "@/lib/format";

export const maxDuration = 60;

/** Pedacito de mp3 que manda el navegador (~1 minuto y medio). */
const MAX_BYTES = 2.5 * 1024 * 1024;

const SYSTEM = `Sos productor e ingeniero de la escena urbana argentina. Escuchás un pedazo de un beat o tema y lo etiquetás con el estilo y el mood que mejor le van, como lo haría alguien del under.
Elegí solo de las listas dadas. Si dudás entre dos, elegí el más específico (por ejemplo Plugg antes que Trap si tiene esos sintes y ese bounce).`;

export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  if (!geminiReady()) return json({ error: "La IA todavía no está prendida." }, 503);

  const form = await req.formData().catch(() => null);
  const audio = form?.get("audio");
  if (!(audio instanceof Blob) || !audio.size) return json({ error: "Falta el audio." }, 400);
  if (audio.size > MAX_BYTES) return json({ error: "El pedazo de audio es muy grande." }, 413);
  const title = String(form?.get("titulo") ?? "").slice(0, 80);
  const bpm = String(form?.get("bpm") ?? "").replace(/\D/g, "").slice(0, 3);

  if (!(await takeAiQuota(user.id, "etiquetas")))
    return json({ error: `Llegaste al límite de sugerencias de hoy (${AI_DAILY_LIMIT.etiquetas}).` }, 429);

  const genres = GENRES.filter((g) => g !== "Otro");
  const schema = {
    type: "object",
    properties: {
      style: { type: "string", enum: genres },
      mood: { type: "string", enum: MOODS },
    },
    required: ["style", "mood"],
  };
  const data = Buffer.from(await audio.arrayBuffer()).toString("base64");
  try {
    const text = await gemini({
      system: SYSTEM,
      parts: [
        { inlineData: { mimeType: "audio/mpeg", data } },
        {
          text: `Título: ${title || "sin título"}${bpm ? `\nBPM: ${bpm}` : ""}
Estilos posibles: ${genres.join(", ")}
Moods posibles: ${MOODS.join(", ")}
Respondé con el estilo y el mood de este audio.`,
        },
      ],
      schema,
      maxTokens: 1024,
      temperature: 0.2,
    });
    const parsed = JSON.parse(text) as { style?: string; mood?: string };
    const style = genres.find((g) => g.toLowerCase() === String(parsed.style ?? "").toLowerCase()) ?? null;
    const mood = MOODS.find((m) => m.toLowerCase() === String(parsed.mood ?? "").toLowerCase()) ?? null;
    if (!style && !mood) return json({ error: "La IA no pudo reconocer el tema." }, 422);
    return json({ style, mood });
  } catch (err) {
    const msg = err instanceof GeminiError ? err.message : String(err);
    console.error("[ia/etiquetas]", msg.slice(0, 200));
    return json({ error: "La IA no respondió. Elegí el estilo y el mood a mano." }, 502);
  }
}
