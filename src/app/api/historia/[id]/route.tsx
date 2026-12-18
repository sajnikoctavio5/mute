import { ImageResponse } from "next/og";

import { BRAND } from "@/lib/brand";
import { SITE_HOST, fitTitle, OgLogo, OgMark, OgTag, OgWave, ogDisplay, ogFonts, ogMono } from "@/lib/og-card";
import { coverUrl, getShareTrack, imageAsDataUrl, roleLabel } from "@/lib/server-data";

/*
  Tarjeta para historias de Instagram (1080 × 1920): portada, título, @usuario, tags,
  onda naranja y la dirección de MUTE. La pide el botón Compartir de cada tema.
  Instagram tapa unos 250 px arriba y abajo con su interfaz: ahí solo va el logo y el pie,
  lo importante queda en el medio.
*/

const W = 1080;
const H = 1920;
const COVER = 800;
const LINE = "#2D2A25"; // token `line`
const PANEL = "#E3DCCB"; // token `panel`

/** División tipo panel de sinte: línea fina con marcas en las puntas (como `panel-rule`). */
function Rule({ width }: { width: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", width }}>
      <div style={{ width: 2, height: 14, background: BRAND.grisOnda }} />
      <div style={{ flex: 1, height: 2, background: LINE }} />
      <div style={{ width: 2, height: 14, background: BRAND.grisOnda }} />
    </div>
  );
}

/**
  Panel para temas sin portada. No repite el título (ya va abajo, grande):
  rótulos de panel arriba, la marca de MUTE grande al centro y la tonalidad abajo.
*/
function PanelCover({ style, bpm, musicalKey }: { style: string | null; bpm: number | null; musicalKey: string | null }) {
  const label = { ...ogMono, fontSize: 26, letterSpacing: "0.14em", color: BRAND.grisTexto };
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        alignItems: "center",
        width: COVER,
        height: COVER,
        padding: 56,
        background: BRAND.grafito,
        border: `2px solid ${LINE}`,
        borderRadius: 10,
      }}
    >
      <div style={{ ...label, display: "flex", justifyContent: "space-between", width: "100%" }}>
        <span>{(style ?? "Beat").toUpperCase()}</span>
        <span>{bpm ? `${bpm} BPM` : ""}</span>
      </div>
      <OgMark height={260} />
      <div style={{ ...label, display: "flex", justifyContent: "space-between", width: "100%" }}>
        <span>{musicalKey ? `TONO ${musicalKey}` : ""}</span>
        <span>MUTE</span>
      </div>
    </div>
  );
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [track, fonts] = await Promise.all([getShareTrack(id), ogFonts()]);
  if (!track) return new Response("Tema no encontrado", { status: 404 });

  const cover = await imageAsDataUrl(coverUrl(track.cover_path));
  const title = track.title.length > 60 ? `${track.title.slice(0, 58)}…` : track.title;
  const username = track.profile?.username;
  const role = roleLabel(track.profile?.role ?? null);
  const tags = [track.style, track.mood, track.bpm ? `${track.bpm} BPM` : null, track.musical_key].filter(
    (t): t is string => Boolean(t),
  );
  const titleSize = fitTitle(title, COVER, 92);
  const WAVE_W = COVER - 112;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: BRAND.carbon,
          padding: "150px 140px 170px",
          fontFamily: "Instrument Sans",
        }}
      >
        {/* Arriba: logo y rótulo de panel */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: COVER }}>
          <OgLogo size={40} />
          <div style={{ ...ogMono, display: "flex", alignItems: "center", gap: 12, fontSize: 20, letterSpacing: "0.14em", color: BRAND.grisTexto }}>
            <div style={{ width: 12, height: 12, background: BRAND.naranja }} />
            DESMUTEÁ EL UNDER
          </div>
        </div>

        {/* Centro: portada, datos y onda */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 40, width: COVER }}>
          {cover ? (
            <img src={cover} alt="" width={COVER} height={COVER} style={{ borderRadius: 10, objectFit: "cover" }} />
          ) : (
            <PanelCover style={track.style} bpm={track.bpm} musicalKey={track.musical_key} />
          )}

          <div style={{ display: "flex", flexDirection: "column", gap: 18, width: COVER }}>
            <div style={{ ...ogDisplay, display: "flex", fontSize: titleSize, lineHeight: 1, color: BRAND.hueso }}>{title}</div>
            {username && (
              <div style={{ display: "flex", alignItems: "baseline", gap: 14 }}>
                <span style={{ fontWeight: 600, fontSize: 40, color: BRAND.hueso }}>@{username}</span>
                {role && <span style={{ ...ogMono, fontSize: 24, color: BRAND.grisTexto }}>· {role}</span>}
              </div>
            )}
            {tags.length > 0 && (
              <div style={{ display: "flex", gap: 12 }}>
                {tags.slice(0, 4).map((t) => (
                  <OgTag key={t}>{t}</OgTag>
                ))}
              </div>
            )}
          </div>

          {/* Reproductor: play naranja y onda que se pinta al avanzar */}
          <div style={{ display: "flex", alignItems: "center", gap: 28, width: COVER }}>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: 84,
                height: 84,
                borderRadius: 42,
                background: BRAND.naranja,
              }}
            >
              <svg width="30" height="34" viewBox="0 0 30 34">
                <path d="M4 2 L28 17 L4 32 Z" fill="#FFFFFF" />
              </svg>
            </div>
            <OgWave seed={id} bars={40} width={WAVE_W} height={84} played={0.38} />
          </div>
        </div>

        {/* Abajo: dirección del sitio */}
        <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 22, width: COVER }}>
          <Rule width={COVER} />
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: COVER }}>
            <span style={{ ...ogMono, fontSize: 26, color: PANEL }}>{SITE_HOST}</span>
            <span style={{ fontWeight: 600, fontSize: 28, color: BRAND.naranja }}>Escuchalo y dejá feedback</span>
          </div>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts,
      headers: { "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" },
    },
  );
}
