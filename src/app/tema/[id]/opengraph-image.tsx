import { ImageResponse } from "next/og";

import { BRAND } from "@/lib/brand";
import { OG_SIZE, fitTitle, OgFooter, OgLogo, OgTag, OgTypeCover, OgWave, ogDisplay, ogFonts, ogMono } from "@/lib/og-card";
import { coverUrl, getShareTrack, imageAsDataUrl, roleLabel } from "@/lib/server-data";

/*
  Tarjeta de cada tema al compartir el link (WhatsApp, Instagram, X):
  tapa, título, @usuario, tags, onda y logo, como en la maqueta del documento de ideas.
*/

export const alt = "Tema en MUTE";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [track, fonts] = await Promise.all([getShareTrack(id), ogFonts()]);
  const cover = track ? await imageAsDataUrl(coverUrl(track.cover_path)) : null;

  const title = track?.title ?? "Tema no encontrado";
  const username = track?.profile?.username;
  const role = roleLabel(track?.profile?.role ?? null);
  const tags = track ? [track.style, track.mood, track.bpm ? `${track.bpm} BPM` : null, track.musical_key].filter(Boolean) : [];
  const titleSize = fitTitle(title, 540, 72);
  const COVER = 470;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: BRAND.carbon,
          padding: 64,
          gap: 56,
          alignItems: "center",
          fontFamily: "Instrument Sans",
        }}
      >
        {cover ? (
          <img src={cover} alt="" width={COVER} height={COVER} style={{ borderRadius: 10, objectFit: "cover" }} />
        ) : (
          <OgTypeCover seed={id} title={title} style={track?.style ?? null} bpm={track?.bpm ?? null} size={COVER} />
        )}

        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", flex: 1, height: COVER }}>
          <OgLogo size={34} />

          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ ...ogDisplay, display: "flex", fontSize: titleSize, lineHeight: 1, color: BRAND.hueso }}>
              {title.length > 60 ? `${title.slice(0, 58)}…` : title}
            </div>
            {username && (
              <div style={{ display: "flex", alignItems: "baseline", gap: 12 }}>
                <span style={{ fontWeight: 600, fontSize: 28, color: BRAND.hueso }}>@{username}</span>
                {role && <span style={{ ...ogMono, fontSize: 20, color: BRAND.grisTexto }}>· {role}</span>}
              </div>
            )}
            {tags.length > 0 && (
              <div style={{ display: "flex", gap: 10 }}>
                {tags.slice(0, 4).map((t) => (
                  <OgTag key={t as string}>{t as string}</OgTag>
                ))}
              </div>
            )}
          </div>

          <OgWave seed={id} bars={46} width={570} height={64} />
          <OgFooter cta="Escuchá y dejá feedback" />
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
