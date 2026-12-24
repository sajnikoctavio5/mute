const numberFmt = new Intl.NumberFormat("es-AR");

export function formatNumber(n: number | null | undefined) {
  return numberFmt.format(n ?? 0);
}

/** 167 → "02:47" */
export function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return "00:00";
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** Fecha relativa corta: "hace 5 min", "hace 2 h", "hace 3 d", o la fecha. */
export function timeAgo(iso: string) {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 60) return "recién";
  if (diff < 3600) return `hace ${Math.floor(diff / 60)} min`;
  if (diff < 86400) return `hace ${Math.floor(diff / 3600)} h`;
  if (diff < 86400 * 7) return `hace ${Math.floor(diff / 86400)} d`;
  return new Date(iso).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
}

/** Precio mínimo por formato (sin máximo). Tiene que coincidir con la regla tracks_price_min de la base. */
export const PRICE_MIN = 100;

/** 4500 → "$4.500" */
export function formatPrice(ars: number) {
  return `$${numberFmt.format(ars)}`;
}

/** Precio corto para tags y botones: "$4.500" o "Desde $4.500" si MP3 y WAV salen distinto. */
export function priceLabel(t: { price_ars: number | null; price_mp3_ars?: number | null; price_wav_ars?: number | null }) {
  if (t.price_ars == null) return null;
  const both = t.price_mp3_ars != null && t.price_wav_ars != null && t.price_mp3_ars !== t.price_wav_ars;
  return both ? `Desde ${formatPrice(t.price_ars)}` : formatPrice(t.price_ars);
}

export function formatStars(avg: number | null | undefined, count?: number | null) {
  if (avg == null || count === 0) return "—";
  return Number(avg).toLocaleString("es-AR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const GENRES = [
  "Trap", "Drill", "Rage", "Plugg", "PluggnB", "Jerk", "RKT", "Reggaetón", "Dembow", "R&B",
  "Hip Hop", "Boom Bap", "Phonk", "Hyperpop", "Afrobeats", "Cumbia", "Lo-fi", "Pop", "Electrónica", "Otro",
];

export const MOODS = [
  "Dark", "Sad", "Chill", "Hype", "Money", "Fronteo", "Love", "Party", "Agresivo", "Melódico", "Bouncy", "Nostalgia",
];

/** Qué se sube: beat (por defecto), canción terminada o sample. */
export const TRACK_KINDS = [
  { value: "beat", label: "Beat" },
  { value: "cancion", label: "Canción terminada" },
  { value: "sample", label: "Sample" },
] as const;

/** Etiqueta corta para mostrar el tipo (tags, fichas). */
export function kindLabel(kind: string | null | undefined) {
  return kind === "cancion" ? "Canción" : kind === "sample" ? "Sample" : "Beat";
}

/** Une la lista base con lo que crearon los usuarios, sin repetir (ignorando mayúsculas). */
export function mergeOptions(base: string[], extra: string[]) {
  const seen = new Set(base.map((s) => s.toLowerCase()));
  return [...base, ...extra.filter((s) => !seen.has(s.toLowerCase()))];
}

/** Mensajes de error amigables, en castellano. */
export function friendlyError(err: unknown) {
  const e = err as { message?: string; code?: string } | null;
  const msg = (err instanceof Error ? err.message : e?.message) ?? String(err);
  const code = e?.code ?? "";
  if (msg.includes("story_invalida")) return msg.split("story_invalida: ")[1] ?? "No se pudo publicar la historia.";
  if (msg.includes("audio_ilegible") || msg.includes("mp3_ilegible")) return "No pudimos leer ese archivo. Probá con otro mp3.";
  if (/stories|story_/.test(msg) && /PGRST20[05]|does not exist|schema cache/.test(msg + code))
    return "Las historias todavía no están activadas en la base.";
  if (msg.includes("rate_limit")) return "Vas muy rápido, esperá un ratito.";
  if (msg.includes("chat_bloqueado")) return "No podés mandarle mensajes a esta persona.";
  if (msg.includes("chat_invalido")) return msg.split("chat_invalido: ")[1] ?? "No se pudo abrir el chat.";
  if (/conversation|start_conversation|messages/.test(msg) && /PGRST20[25]|does not exist|Could not find the (table|function)/.test(msg + code))
    return "El chat todavía no está activado en la base.";
  if (/\bimages\b/.test(msg) && /column|PGRST204|does not exist/.test(msg + code))
    return "Las fotos en los posteos todavía no están activadas en la base.";
  if (/\bkind\b/.test(msg) && /column|PGRST204|does not exist/.test(msg + code))
    return "El tipo de tema (beat, canción o sample) todavía no está activado en la base.";
  if (msg.includes("version_invalida")) return "Esa versión no es válida: tiene que ser de un tema tuyo.";
  if (/credits|version_of|version_label/.test(msg) && /column|schema cache|PGRST204|does not exist/i.test(msg + code)) return "Los créditos y versiones todavía no están activados en la base.";
  if (/is_private/.test(msg)) return "Los temas privados todavía no están activados en la base.";
  if (msg.includes("playlist_limit")) return msg.split("playlist_limit: ")[1] ?? "Llegaste al máximo de playlists.";
  if (msg.includes("playlist_tracks_pkey")) return "Ese tema ya está en la playlist.";
  if (/playlist/.test(msg) && (/PGRST205|does not exist|Could not find the table/.test(msg + code)))
    return "Las playlists todavía no están activadas en la base.";
  if (/Invalid login credentials/i.test(msg)) return "Mail o contraseña incorrectos.";
  if (/Email not confirmed/i.test(msg)) return "Todavía no confirmaste tu mail. Revisá tu casilla (y el spam).";
  if (/already registered|already been registered/i.test(msg)) return "Ya hay una cuenta con ese mail. Probá entrar.";
  if (/Password should be at least/i.test(msg)) return "La contraseña tiene que tener al menos 6 caracteres.";
  if (/same.*password|different from the old/i.test(msg)) return "La contraseña nueva tiene que ser distinta de la anterior.";
  if (/email.*invalid|invalid.*email/i.test(msg)) return "Ese mail no parece válido.";
  if (/security purposes|after \d+ seconds/i.test(msg)) return "Esperá unos segundos antes de volver a intentar.";
  if (code === "23505" || /duplicate key/i.test(msg)) {
    if (/username/i.test(msg)) return "Ese nombre de usuario ya está tomado.";
    return "Eso ya estaba hecho.";
  }
  if (code === "42501" || /row-level security|permission denied/i.test(msg))
    return "No podés hacer eso (puede que esta persona te haya bloqueado).";
  if (msg.includes("cart_own")) return "No podés comprar tu propio beat.";
  if (msg.includes("cart_full")) return "El carrito tiene un máximo de 50 cosas.";
  if (msg.includes("cart_invalid")) return "Ese formato ya no está a la venta.";
  if (/tracks_price_min/.test(msg)) return "El precio mínimo es $100.";
  if (/tracks_format_needs_file/.test(msg)) return "Cada formato que vendés necesita su archivo.";
  if (/tracks_credits/.test(msg)) return "Revisá los créditos: hasta 12.";
  if (code === "23514" || /violates check constraint/i.test(msg)) return "Revisá los datos: algún campo no es válido.";
  if (/exceeded the maximum allowed size|Payload too large|too large/i.test(msg)) return "El archivo es muy pesado.";
  if (/mime type|invalid_mime/i.test(msg)) return "Ese tipo de archivo no está permitido.";
  if (/fetch|network/i.test(msg)) return "No hay conexión. Revisá tu internet y probá de nuevo.";
  return "Algo salió mal. Probá de nuevo en un momento.";
}

/** Tema "nuevo": subido hace menos de 48 horas (se marca con el verde señal). */
export function isNew(iso: string) {
  return Date.now() - new Date(iso).getTime() < 48 * 3600 * 1000;
}
