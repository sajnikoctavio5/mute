import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase del SERVIDOR (clave secreta: se saltea RLS).
 * Solo se usa en rutas /api. Nunca se importa desde un componente del navegador.
 */
let admin: SupabaseClient | null = null;

export function supabaseAdmin() {
  if (admin) return admin;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("config: falta SUPABASE_SECRET_KEY en Vercel");
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

/** El usuario logueado que hace el pedido (por el token de Supabase en Authorization). */
export async function requestUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  if (!token) return null;
  const { data, error } = await supabaseAdmin().auth.getUser(token);
  if (error || !data.user) return null;
  return data.user;
}

/** Respuesta JSON que no se guarda en caché. */
export function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
