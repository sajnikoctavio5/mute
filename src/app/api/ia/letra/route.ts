import { json, requestUser } from "@/lib/server/admin";
import { takeAiQuota, AI_DAILY_LIMIT } from "@/lib/server/ai-limit";
import { gemini, GeminiError, geminiReady } from "@/lib/server/gemini";
import { LYRIC_LIMITS, LYRIC_MODES, type LyricMode } from "@/lib/ia-prompts";

export const maxDuration = 60;

const SYSTEM = `Sos un compositor y letrista de la escena urbana argentina (trap, drill, RKT, reggaetón, R&B, boom bap, cumbia).
Ayudás a cantantes de MUTE a escribir letras sobre un beat. Escribís en español rioplatense, con voseo y el lenguaje real de la calle y el under, sin sonar a publicidad ni a poema escolar.
Reglas:
- Todo lo que escribas tiene que ser original. Nunca copies ni cites letras de canciones existentes.
- Respetá el estilo, el mood y el BPM del beat: a más BPM, frases más cortas y cortadas; en temas lentos, más melodía.
- Cuidá la métrica: las barras de un mismo bloque con una cantidad de sílabas parecida, y rimas al final (consonantes o asonantes, y rimas internas cuando sume).
- Podés usar malas palabras si van con el estilo, pero nada de odio ni ataques a grupos de personas.
- Respondé solo con lo pedido, sin introducciones ni explicaciones largas. Texto plano, sin markdown, sin asteriscos ni títulos.`;

const TASK: Record<LyricMode, string> = {
  seguir:
    "Escribí las próximas 4 barras que sigan la letra, con el mismo flow, tema y esquema de rima. Si la letra está vacía, escribí 4 barras de arranque (un gancho). Solo las 4 líneas.",
  rimas:
    "Dame palabras y frases cortas que rimen con el final de la última línea escrita (o con la palabra del pedido, si hay). Separá en dos renglones: 'Consonantes:' y 'Asonantes:', cada uno con 8 a 12 opciones separadas por coma, que se usen de verdad en el under argentino.",
  ideas:
    "Proponé 4 ideas para la letra de este tema, que vayan con el beat. Cada idea en una línea: un concepto corto y una frase gancho de ejemplo entre comillas.",
  pulir:
    "Revisá la letra: marcá hasta 4 líneas que rompan la métrica o tengan una rima floja, y para cada una escribí la línea original y una versión mejorada, así: 'Antes: …' y en el renglón siguiente 'Mejor: …'. Si está todo bien, decilo en una línea.",
};

export async function POST(req: Request) {
  const user = await requestUser(req);
  if (!user) return json({ error: "Necesitás entrar a tu cuenta." }, 401);
  if (!geminiReady()) return json({ error: "La IA todavía no está prendida." }, 503);

  const body = (await req.json().catch(() => ({}))) as {
    modo?: string;
    letra?: string;
    pedido?: string;
    tema?: { title?: string; bpm?: number | null; key?: string | null; style?: string | null; mood?: string | null };
  };
  const mode = body.modo as LyricMode;
  if (!(mode in LYRIC_MODES)) return json({ error: "Elegí qué querés que haga la IA." }, 400);
  const letra = String(body.letra ?? "").slice(-LYRIC_LIMITS.letra);
  const pedido = String(body.pedido ?? "").slice(0, LYRIC_LIMITS.pedido).trim();
  const t = body.tema ?? {};
  const clip = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");
  const bpm = typeof t.bpm === "number" && t.bpm >= 40 && t.bpm <= 250 ? Math.round(t.bpm) : null;

  if (!(await takeAiQuota(user.id, "letra")))
    return json({ error: `Llegaste al límite de hoy (${AI_DAILY_LIMIT.letra} pedidos). Mañana tenés más.` }, 429);

  const beat = [
    `Beat: "${clip(t.title, 80) || "sin título"}"`,
    clip(t.style, 30) && `Estilo: ${clip(t.style, 30)}`,
    clip(t.mood, 30) && `Mood: ${clip(t.mood, 30)}`,
    bpm && `BPM: ${bpm}`,
    clip(t.key, 8) && `Tonalidad: ${clip(t.key, 8)}`,
  ]
    .filter(Boolean)
    .join("\n");

  const prompt = `${beat}

Letra hasta ahora:
${letra.trim() ? letra : "(vacía)"}

Tarea: ${TASK[mode]}${pedido ? `\nPedido de la persona: ${pedido}` : ""}`;

  try {
    const text = await gemini({ system: SYSTEM, parts: [{ text: prompt }], maxTokens: 2048, temperature: mode === "pulir" ? 0.5 : 1 });
    return json({ text: text.replace(/\*\*/g, "").slice(0, 3000) });
  } catch (err) {
    const msg = err instanceof GeminiError ? err.message : String(err);
    if (msg === "blocked") return json({ error: "La IA no quiso responder eso. Probá pedirlo de otra forma." }, 422);
    console.error("[ia/letra]", msg.slice(0, 200));
    return json({ error: "La IA no respondió. Intentá de nuevo en un rato." }, 502);
  }
}
