import { supabaseAdmin } from "@/lib/server/admin";

/**
 * Límite de uso de la IA por persona, por día (para que nadie gaste la cuota de todos).
 * Se cuenta en la tabla ai_usage (migración 20261216_ia_uso.sql). Si la tabla todavía no existe,
 * se cuenta en la memoria del servidor: sirve igual, aunque se reinicia con cada publicación.
 */

export type AiKind = "letra" | "etiquetas";

export const AI_DAILY_LIMIT: Record<AiKind, number> = { letra: 30, etiquetas: 20 };

const memory = new Map<string, number[]>();
const DAY = 24 * 60 * 60 * 1000;

/** true si todavía puede usarla (y anota el uso). */
export async function takeAiQuota(userId: string, kind: AiKind): Promise<boolean> {
  const limit = AI_DAILY_LIMIT[kind];
  const since = new Date(Date.now() - DAY).toISOString();
  try {
    const db = supabaseAdmin();
    const { count, error } = await db
      .from("ai_usage")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)
      .eq("kind", kind)
      .gte("created_at", since);
    if (error) throw error;
    if ((count ?? 0) >= limit) return false;
    const { error: insErr } = await db.from("ai_usage").insert({ user_id: userId, kind });
    if (insErr) throw insErr;
    return true;
  } catch {
    const key = `${userId}:${kind}`;
    const now = Date.now();
    const recent = (memory.get(key) ?? []).filter((t) => now - t < DAY);
    if (recent.length >= limit) return false;
    recent.push(now);
    memory.set(key, recent);
    return true;
  }
}
