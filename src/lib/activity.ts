"use client";

import { useEffect, useSyncExternalStore } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { getUnreadMessages, type Message } from "@/lib/chat";
import { getUnreadCount } from "@/lib/queries";
import { supabase } from "@/lib/supabase";

/*
  Globitos de la app (notificaciones y mensajes sin leer), en tiempo real con Supabase Realtime.
  Una sola suscripción por sesión, compartida por la barra de arriba, la lateral y las pantallas.
  Si la base todavía no tiene el tiempo real activado, igual se actualiza al volver a la pestaña.
*/

type Counts = { notifications: number; messages: number };
type Event = { kind: "notification" } | { kind: "message"; message: Message; type: "INSERT" | "UPDATE" };

let uid: string | null = null;
let counts: Counts = { notifications: 0, messages: 0 };
let channel: RealtimeChannel | null = null;
let users = 0;
const countListeners = new Set<() => void>();
const eventListeners = new Set<(e: Event) => void>();

function emit() {
  for (const l of countListeners) l();
}

export async function refreshActivity() {
  const id = uid;
  if (!id) return;
  const [notifications, messages] = await Promise.all([getUnreadCount(id), getUnreadMessages(id)]);
  if (id !== uid) return;
  counts = { notifications, messages };
  emit();
}

/** Para marcar algo leído al toque (sin esperar a la base). */
export function setActivity(update: Partial<Counts>) {
  counts = { ...counts, ...update };
  emit();
}

function connect(id: string) {
  if (uid === id && channel) return;
  disconnect();
  uid = id;
  void refreshActivity();
  channel = supabase
    .channel(`activity-${id}`)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${id}` }, () => {
      void refreshActivity();
      for (const l of eventListeners) l({ kind: "notification" });
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `recipient_id=eq.${id}` }, (p) => {
      void refreshActivity();
      for (const l of eventListeners) l({ kind: "message", message: p.new as Message, type: "INSERT" });
    })
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `sender_id=eq.${id}` }, (p) => {
      // Lo que mandás desde otro dispositivo también aparece.
      for (const l of eventListeners) l({ kind: "message", message: p.new as Message, type: "INSERT" });
    })
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `sender_id=eq.${id}` }, (p) => {
      // La otra persona leyó tu mensaje ("Visto").
      for (const l of eventListeners) l({ kind: "message", message: p.new as Message, type: "UPDATE" });
    })
    .subscribe();
}

function disconnect() {
  if (channel) void supabase.removeChannel(channel);
  channel = null;
  uid = null;
  counts = { notifications: 0, messages: 0 };
  emit();
}

function subscribe(l: () => void) {
  countListeners.add(l);
  return () => countListeners.delete(l);
}
const snapshot = () => counts;
const serverSnapshot = () => counts;

/** Globitos sin leer. Pasale el id de la sesión (o null si no hay cuenta). */
export function useActivity(userId: string | null | undefined) {
  useEffect(() => {
    if (!userId) return;
    users++;
    connect(userId);
    const onFocus = () => void refreshActivity();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      users--;
      // Se desconecta recién si nadie más la usa (por ejemplo, al salir de la cuenta).
      setTimeout(() => {
        if (users === 0) disconnect();
      }, 0);
    };
  }, [userId]);
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot);
}

/** Escuchar lo que llega en tiempo real (mensajes nuevos, "visto", notificaciones). */
export function useActivityEvents(handler: (e: Event) => void, deps: React.DependencyList) {
  useEffect(() => {
    eventListeners.add(handler);
    return () => {
      eventListeners.delete(handler);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
