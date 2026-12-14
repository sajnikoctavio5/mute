"use client";

import { useEffect, useState } from "react";

import { useAccountGate } from "@/components/auth/account-gate";
import { supabase } from "@/lib/supabase";
import type { ProfileLite } from "@/lib/types";

export type Format = "mp3" | "wav";

export type CartItem = {
  track_id: string;
  format: Format;
  created_at: string;
  track: {
    id: string;
    title: string;
    cover_path: string | null;
    user_id: string;
    price_mp3_ars: number | null;
    price_wav_ars: number | null;
    profile: ProfileLite | null;
  } | null;
};

/** Aviso para que los contadores del carrito se actualicen al toque. */
const EVENT = "mute:cart";
function notify() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENT));
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

/** Precio actual de un ítem (null si el productor dejó de vender ese formato). */
export function itemPrice(item: CartItem) {
  if (!item.track) return null;
  return item.format === "mp3" ? item.track.price_mp3_ars : item.track.price_wav_ars;
}

export async function getCart(uid: string) {
  const { data, error } = await supabase
    .from("cart_items")
    .select(
      "track_id,format,created_at," +
        "track:tracks!cart_items_track_id_fkey(id,title,cover_path,user_id,price_mp3_ars,price_wav_ars," +
        "profile:profiles!tracks_user_id_fkey(username,display_name,avatar_url))",
    )
    .eq("user_id", uid)
    .order("created_at", { ascending: true });
  fail(error);
  return (data ?? []) as unknown as CartItem[];
}

/** Formatos de un beat que ya están en mi carrito. */
export async function getCartFormats(uid: string, trackId: string) {
  const { data, error } = await supabase.from("cart_items").select("format").eq("user_id", uid).eq("track_id", trackId);
  fail(error);
  return (data ?? []).map((r) => r.format as Format);
}

export async function addToCart(uid: string, trackId: string, format: Format) {
  const { error } = await supabase.from("cart_items").insert({ user_id: uid, track_id: trackId, format });
  // Si ya estaba, no pasa nada.
  if (error && error.code !== "23505") fail(error);
  notify();
}

export async function removeFromCart(uid: string, trackId: string, format: Format) {
  const { error } = await supabase.from("cart_items").delete().eq("user_id", uid).eq("track_id", trackId).eq("format", format);
  fail(error);
  notify();
}

/** Cantidad de cosas en mi carrito (0 sin sesión). Se actualiza sola al agregar o sacar. */
export function useCartCount() {
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!uid) return;
    let alive = true;
    const load = () => {
      supabase
        .from("cart_items")
        .select("track_id", { count: "exact", head: true })
        .eq("user_id", uid)
        .then(({ count: n }) => alive && setCount(n ?? 0));
    };
    load();
    window.addEventListener(EVENT, load);
    return () => {
      alive = false;
      window.removeEventListener(EVENT, load);
    };
  }, [uid]);

  return uid ? count : 0;
}
