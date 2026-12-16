import { supabase } from "@/lib/supabase";
import { TRACK_COLUMNS } from "@/lib/queries";
import type { ProfileLite, Track } from "@/lib/types";

/*
  Chat uno a uno (tablas conversations y messages, migración 20261216_chat_y_notificaciones.sql).
  Todo pasa por RLS: cada uno ve solo sus conversaciones. recipient_id lo completa la base.
  Si la migración todavía no se aplicó, las funciones tiran un error que chatMissing() reconoce.
*/

export type ChatPeer = ProfileLite & { id: string };

export type Conversation = {
  id: string;
  user_a: string;
  user_b: string;
  last_message_at: string;
  last_message_preview: string | null;
  last_sender_id: string | null;
  peer: ChatPeer | null;
  unread: number;
};

export type Message = {
  id: string;
  conversation_id: string;
  sender_id: string;
  recipient_id: string;
  body: string | null;
  track_id: string | null;
  created_at: string;
  read_at: string | null;
  /** Solo en el navegador: se está mandando (todavía no lo confirmó la base). */
  pending?: boolean;
};

const PEER = "id,username,display_name,avatar_url";

/** ¿El error es porque la base todavía no tiene el chat? */
export function chatMissing(err: unknown) {
  const e = err as { message?: string; code?: string } | null;
  const text = `${e?.message ?? String(err)} ${e?.code ?? ""}`;
  return /PGRST205|PGRST202|42P01|Could not find the (table|function)|does not exist/.test(text) && /conversation|messages|start_conversation/.test(text);
}

function fail(error: { message: string; code?: string } | null) {
  if (error) throw error;
}

/** Bandeja: tus conversaciones, la más reciente primero, con la otra persona y cuántos sin leer. */
export async function getConversations(uid: string): Promise<Conversation[]> {
  const { data, error } = await supabase
    .from("conversations")
    .select(
      `id,user_a,user_b,last_message_at,last_message_preview,last_sender_id,` +
        `a:profiles!conversations_user_a_fkey(${PEER}),b:profiles!conversations_user_b_fkey(${PEER})`,
    )
    .or(`user_a.eq.${uid},user_b.eq.${uid}`)
    .order("last_message_at", { ascending: false })
    .limit(100);
  fail(error);
  const rows = (data ?? []) as unknown as (Omit<Conversation, "peer" | "unread"> & { a: ChatPeer | null; b: ChatPeer | null })[];

  // Sin leer por conversación (una sola consulta).
  const { data: unread } = await supabase
    .from("messages")
    .select("conversation_id")
    .eq("recipient_id", uid)
    .is("read_at", null)
    .limit(1000);
  const counts = new Map<string, number>();
  for (const m of unread ?? []) counts.set(m.conversation_id, (counts.get(m.conversation_id) ?? 0) + 1);

  return rows
    // Una conversación abierta sin mensajes no se muestra en la bandeja.
    .filter((r) => r.last_message_preview != null)
    .map(({ a, b, ...r }) => ({ ...r, peer: r.user_a === uid ? b : a, unread: counts.get(r.id) ?? 0 }));
}

/** Una conversación con la otra persona. */
export async function getConversation(id: string, uid: string) {
  const { data, error } = await supabase
    .from("conversations")
    .select(`id,user_a,user_b,a:profiles!conversations_user_a_fkey(${PEER}),b:profiles!conversations_user_b_fkey(${PEER})`)
    .eq("id", id)
    .maybeSingle();
  fail(error);
  if (!data) return null;
  const row = data as unknown as { id: string; user_a: string; user_b: string; a: ChatPeer | null; b: ChatPeer | null };
  return { id: row.id, peer: row.user_a === uid ? row.b : row.a };
}

/** Mensajes de una conversación, del más viejo al más nuevo. Con `before` trae los anteriores. */
export async function getMessages(conversationId: string, before?: string, limit = 40) {
  let q = supabase
    .from("messages")
    .select("id,conversation_id,sender_id,recipient_id,body,track_id,created_at,read_at")
    .eq("conversation_id", conversationId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (before) q = q.lt("created_at", before);
  const { data, error } = await q;
  fail(error);
  return ((data ?? []) as Message[]).reverse();
}

/** Temas compartidos en el chat (para dibujar la tarjeta con portada y play). */
export async function getTracksByIds(ids: string[]) {
  if (!ids.length) return [];
  const { data, error } = await supabase.from("tracks").select(TRACK_COLUMNS).in("id", ids);
  fail(error);
  return (data ?? []) as unknown as Track[];
}

/** Abre (o crea) la conversación con alguien y devuelve su id. */
export async function startConversation(otherId: string) {
  const { data, error } = await supabase.rpc("start_conversation", { other: otherId });
  fail(error);
  return data as string;
}

export async function sendMessage(conversationId: string, senderId: string, body: string | null, trackId: string | null = null) {
  const { data, error } = await supabase
    .from("messages")
    .insert({ conversation_id: conversationId, sender_id: senderId, body: body?.trim() || null, track_id: trackId })
    .select("id,conversation_id,sender_id,recipient_id,body,track_id,created_at,read_at")
    .single();
  fail(error);
  return data as Message;
}

export async function deleteMessage(id: string) {
  const { error } = await supabase.from("messages").delete().eq("id", id);
  fail(error);
}

export async function markConversationRead(conversationId: string) {
  await supabase.rpc("mark_conversation_read", { conv: conversationId });
}

/** Cuántos mensajes sin leer tenés en total (para el globito). 0 si el chat todavía no existe. */
export async function getUnreadMessages(uid: string) {
  const { count, error } = await supabase
    .from("messages")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", uid)
    .is("read_at", null);
  if (error) return 0;
  return count ?? 0;
}
