import { ImageResponse } from "next/og";

import { BRAND } from "@/lib/brand";
import { OG_SIZE, OgLogo, OgWave, ogFonts, ogMono } from "@/lib/og-card";

/* Tarjeta general de MUTE (inicio y pantallas sin tarjeta propia). */

export const alt = "MUTE: desmuteá el under";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const fonts = await ogFonts();
  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 40,
          width: "100%",
          height: "100%",
          background: BRAND.carbon,
          fontFamily: "Instrument Sans",
        }}
      >
        <OgLogo size={124} />
        <div style={{ ...ogMono, display: "flex", fontSize: 26, letterSpacing: "0.4em", color: BRAND.grisTexto }}>
          {BRAND.lema.toUpperCase()}
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#E5E5EA", fontWeight: 500 }}>
          Subí el beat. Encontrá la voz.
        </div>
        <div style={{ display: "flex", position: "absolute", bottom: 56 }}>
          <OgWave seed="mute" bars={72} width={1000} height={40} played={0.3} />
        </div>
      </div>
    ),
    { ...size, fonts },
  );
}
