/**
 * Llamadas a Gemini (Google). Solo del lado del servidor: la clave GEMINI_API_KEY vive en Vercel
 * y nunca llega al navegador. Se usa la API REST directa, sin paquetes extra.
 */

const API = "https://generativelanguage.googleapis.com/v1beta/models";
/** Modelo principal y de respaldo (si Google retira uno, se cambia con GEMINI_MODEL en Vercel). */
const MODELS = [process.env.GEMINI_MODEL, "gemini-3.6-flash", "gemini-3.5-flash-lite"].filter(Boolean) as string[];

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

type Options = {
  system: string;
  parts: GeminiPart[];
  /** JSON Schema de la respuesta: si está, Gemini contesta JSON. */
  schema?: Record<string, unknown>;
  maxTokens?: number;
  temperature?: number;
};

export class GeminiError extends Error {}

export function geminiReady() {
  return !!process.env.GEMINI_API_KEY;
}

/** Devuelve el texto de la respuesta. Prueba el modelo siguiente si uno no existe más. */
export async function gemini({ system, parts, schema, maxTokens = 2048, temperature = 0.9 }: Options): Promise<string> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new GeminiError("config: falta GEMINI_API_KEY");
  const body = JSON.stringify({
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: "user", parts }],
    generationConfig: {
      maxOutputTokens: maxTokens,
      temperature,
      ...(schema ? { responseMimeType: "application/json", responseJsonSchema: schema } : {}),
    },
  });
  let last = "";
  for (const model of [...new Set(MODELS)]) {
    const res = await fetch(`${API}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body,
      cache: "no-store",
      signal: AbortSignal.timeout(45_000),
    });
    if (res.status === 404) {
      last = `modelo ${model} no disponible`;
      continue;
    }
    const json = (await res.json().catch(() => null)) as {
      candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
      promptFeedback?: { blockReason?: string };
      error?: { message?: string };
    } | null;
    if (!res.ok) throw new GeminiError(`gemini ${res.status}: ${json?.error?.message?.slice(0, 200) ?? ""}`);
    if (json?.promptFeedback?.blockReason) throw new GeminiError("blocked");
    const text = (json?.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && p.text)
      .map((p) => p.text)
      .join("")
      .trim();
    if (!text) throw new GeminiError(json?.candidates?.[0]?.finishReason === "SAFETY" ? "blocked" : "empty");
    return text;
  }
  throw new GeminiError(last || "sin modelo");
}
