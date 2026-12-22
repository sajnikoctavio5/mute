/*
  Videoclips por link: el video vive en YouTube, TikTok o Instagram y en MUTE se muestra embebido.
  No se sube ningún archivo de video a Supabase.
*/

export type VideoProvider = "youtube" | "tiktok" | "instagram";

export type VideoEmbed = {
  provider: VideoProvider;
  /** Dirección del reproductor embebido (lo que va en el iframe). */
  embedUrl: string;
  /** Link limpio al video original (para "Ver en YouTube", etc.). */
  watchUrl: string;
  /** Formato del video: horizontal (YouTube común) o vertical (Shorts, TikTok, Reels). */
  vertical: boolean;
};

export const VIDEO_PROVIDER_LABEL: Record<VideoProvider, string> = {
  youtube: "YouTube",
  tiktok: "TikTok",
  instagram: "Instagram",
};

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const IG_CODE = /^[A-Za-z0-9_-]{5,40}$/;
const TT_ID = /^\d{8,25}$/;

/** Hosts de links cortos de TikTok (los que da el botón Compartir del celu): hay que resolverlos. */
export function isTikTokShortLink(raw: string) {
  const u = toUrl(raw);
  if (!u) return false;
  const host = u.hostname.toLowerCase();
  return host === "vm.tiktok.com" || host === "vt.tiktok.com" || (isHost(host, "tiktok.com") && /^\/t\/[A-Za-z0-9]+\/?$/.test(u.pathname));
}

function toUrl(raw: string): URL | null {
  const s = raw.trim();
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!u.hostname.includes(".")) return null;
    return u;
  } catch {
    return null;
  }
}

/** true si `host` es el dominio o un subdominio de él (www., m., music.…). */
function isHost(host: string, domain: string) {
  return host === domain || host.endsWith(`.${domain}`);
}

/**
  Lee un link pegado por el usuario. Devuelve el reproductor embebido o null si no es un video
  de YouTube, TikTok o Instagram que se pueda mostrar.
*/
export function parseVideoUrl(raw: string | null | undefined): VideoEmbed | null {
  if (!raw) return null;
  const u = toUrl(raw);
  if (!u) return null;
  const host = u.hostname.toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);

  // ---------- YouTube ----------
  if (host === "youtu.be" || isHost(host, "youtube.com") || isHost(host, "youtube-nocookie.com")) {
    let id: string | null = null;
    let vertical = false;
    if (host === "youtu.be") id = parts[0] ?? null;
    else if (parts[0] === "watch") id = u.searchParams.get("v");
    else if (["embed", "live", "v"].includes(parts[0] ?? "")) id = parts[1] ?? null;
    else if (parts[0] === "shorts") {
      id = parts[1] ?? null;
      vertical = true;
    }
    if (!id || !YT_ID.test(id)) return null;
    return {
      provider: "youtube",
      embedUrl: `https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`,
      watchUrl: vertical ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}`,
      vertical,
    };
  }

  // ---------- TikTok ----------
  if (isHost(host, "tiktok.com")) {
    // tiktok.com/@usuario/video/123… (también /embed/v2/123… y /player/v1/123…)
    const i = parts.findIndex((p) => p === "video" || p === "v2" || p === "v1");
    const id = i >= 0 ? parts[i + 1] : null;
    if (!id || !TT_ID.test(id)) return null;
    const user = parts[0]?.startsWith("@") ? parts[0] : null;
    return {
      provider: "tiktok",
      embedUrl: `https://www.tiktok.com/player/v1/${id}?rel=0&description=0&music_info=0`,
      watchUrl: user ? `https://www.tiktok.com/${user}/video/${id}` : `https://www.tiktok.com/player/v1/${id}`,
      vertical: true,
    };
  }

  // ---------- Instagram ----------
  if (isHost(host, "instagram.com")) {
    // instagram.com/reel/CODE, /reels/CODE, /p/CODE, /tv/CODE (a veces con el usuario adelante)
    const i = parts.findIndex((p) => ["reel", "reels", "p", "tv"].includes(p));
    const code = i >= 0 ? parts[i + 1] : null;
    if (!code || !IG_CODE.test(code)) return null;
    const kind = parts[i] === "p" ? "p" : parts[i] === "tv" ? "tv" : "reel";
    return {
      provider: "instagram",
      embedUrl: `https://www.instagram.com/${kind}/${code}/embed/`,
      watchUrl: `https://www.instagram.com/${kind}/${code}/`,
      vertical: true,
    };
  }

  return null;
}

/** Mensaje para el formulario cuando el link no sirve (o null si está bien o vacío). */
export function videoUrlError(raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (isTikTokShortLink(s)) return null; // se resuelve al guardar
  const u = toUrl(s);
  if (!u) return "Eso no parece un link.";
  const host = u.hostname.toLowerCase();
  const known = host === "youtu.be" || ["youtube.com", "tiktok.com", "instagram.com"].some((d) => isHost(host, d));
  if (!known) return "Solo links de YouTube, TikTok o Instagram.";
  if (parseVideoUrl(s)) return null;
  if (isHost(host, "instagram.com") && /\/stories\//.test(u.pathname)) return "Las historias de Instagram no se pueden mostrar. Usá un reel o un posteo.";
  return "No encontré el video en ese link. Copiá el link del video (no del perfil).";
}
