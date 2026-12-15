import { ImageResponse } from "next/og";

import { BRAND } from "@/lib/brand";
import { OG_SIZE, fitTitle, OgFooter, OgLogo, OgTag, OgWave, ogDisplay, ogFonts, ogMono } from "@/lib/og-card";
import { getShareProfile, imageAsDataUrl, roleLabel } from "@/lib/server-data";

/* Tarjeta de un perfil al compartir el link: foto, nombre, @usuario, rol, estilos y cantidad de temas. */

export const alt = "Perfil en MUTE";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const [profile, fonts] = await Promise.all([getShareProfile(decodeURIComponent(username)), ogFonts()]);
  const avatar = profile ? await imageAsDataUrl(profile.avatar_url) : null;

  const name = profile?.display_name || profile?.username || "Perfil no encontrado";
  const role = roleLabel(profile?.role ?? null);
  const initials = name.replace(/[^A-Za-zÀ-ÿ0-9]/g, "").slice(0, 2).toUpperCase() || "M";
  const nameSize = fitTitle(name, 700, 92);
  const AV = 300;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          width: "100%",
          height: "100%",
          background: BRAND.carbon,
          padding: 64,
          fontFamily: "Instrument Sans",
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <OgLogo size={34} />
          <span style={{ ...ogMono, fontSize: 18, letterSpacing: "0.3em", color: BRAND.grisTexto }}>PERFIL</span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 52 }}>
          {avatar ? (
            <img src={avatar} alt="" width={AV} height={AV} style={{ borderRadius: 10, objectFit: "cover" }} />
          ) : (
            <div
              style={{
                ...ogDisplay,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                width: AV,
                height: AV,
                background: BRAND.grafito,
                border: "1px solid #2E2E32",
                borderRadius: 10,
                fontSize: 110,
                color: "#8E8E93",
              }}
            >
              {initials}
            </div>
          )}
          <div style={{ display: "flex", flexDirection: "column", gap: 18, flex: 1 }}>
            <div style={{ ...ogDisplay, display: "flex", fontSize: nameSize, lineHeight: 1, color: BRAND.hueso }}>
              {name.length > 28 ? `${name.slice(0, 26)}…` : name}
            </div>
            {profile && (
              <div style={{ ...ogMono, display: "flex", gap: 14, fontSize: 24, color: BRAND.grisTexto }}>
                <span>@{profile.username}</span>
                {role && <span>· {role}</span>}
                <span>· {profile.tracks} {profile.tracks === 1 ? "tema" : "temas"}</span>
              </div>
            )}
            {profile?.styles && profile.styles.length > 0 && (
              <div style={{ display: "flex", gap: 10 }}>
                {profile.styles.slice(0, 4).map((s) => (
                  <OgTag key={s}>{s}</OgTag>
                ))}
              </div>
            )}
            <OgWave seed={profile?.username ?? username} bars={40} width={600} height={48} played={0.2} />
          </div>
        </div>

        <OgFooter cta="Escuchá sus temas" />
      </div>
    ),
    { ...size, fonts },
  );
}
