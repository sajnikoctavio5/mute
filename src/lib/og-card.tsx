import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { BRAND, MARK_BARS, MARK_H, MARK_LINE, MARK_W, seededWave, toneColor } from "@/lib/brand";

/*
  Piezas para las imágenes que aparecen al compartir un link (1200 × 630).
  Las dibuja next/og (Satori): solo flexbox y estilos en línea.
*/

export const OG_SIZE = { width: 1200, height: 630 };

const fontsDir = join(process.cwd(), "src/assets/fonts");
let fontsPromise: Promise<{ name: string; data: Buffer; weight: 500 | 600 | 900; style: "normal" }[]> | null = null;

/** Archivo expandida (títulos), Instrument Sans (texto) y JetBrains Mono (datos). */
export function ogFonts() {
  fontsPromise ??= Promise.all([
    readFile(join(fontsDir, "Archivo-Expanded-Black.ttf")),
    readFile(join(fontsDir, "InstrumentSans-Medium.ttf")),
    readFile(join(fontsDir, "InstrumentSans-SemiBold.ttf")),
    readFile(join(fontsDir, "JetBrainsMono-Medium.ttf")),
  ]).then(([archivo, sans500, sans600, mono]) => [
    { name: "Archivo", data: archivo, weight: 900 as const, style: "normal" as const },
    { name: "Instrument Sans", data: sans500, weight: 500 as const, style: "normal" as const },
    { name: "Instrument Sans", data: sans600, weight: 600 as const, style: "normal" as const },
    { name: "JetBrains Mono", data: mono, weight: 500 as const, style: "normal" as const },
  ]);
  return fontsPromise;
}

export const SITE_HOST = new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "https://mute-ar.vercel.app").host;

/** Tamaño de letra para que el título entre en `width` (Archivo expandida ocupa ~0,95 em por letra). */
export function fitTitle(text: string, width: number, max: number, lines = 2) {
  const longest = Math.max(1, ...text.split(/\s+/).map((w) => w.length));
  const byWord = width / (longest * 0.98);
  const byTotal = (width * lines) / (Math.max(1, text.length) * 0.98);
  return Math.floor(Math.min(max, byWord, byTotal));
}

const display = { fontFamily: "Archivo", fontWeight: 900, textTransform: "uppercase" as const, letterSpacing: "-0.02em" };
const mono = { fontFamily: "JetBrains Mono", fontWeight: 500 };

/** La marca B (onda que se corta) como SVG, para Satori. */
export function OgMark({ height }: { height: number }) {
  const width = (height * MARK_W) / MARK_H;
  const mid = MARK_H / 2;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${MARK_W} ${MARK_H}`}>
      {MARK_BARS.map((b, i) => (
        <rect key={i} x={b.x} y={mid - b.h / 2} width={b.w} height={b.h} fill={toneColor(b.tone)} />
      ))}
      <rect
        x={MARK_LINE.x1}
        y={mid - MARK_LINE.thickness / 2}
        width={MARK_LINE.x2 - MARK_LINE.x1}
        height={MARK_LINE.thickness}
        fill={BRAND.naranja}
      />
    </svg>
  );
}

/** Logo completo: marca + palabra. `size` es el tamaño de la letra. */
export function OgLogo({ size }: { size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.28 }}>
      <OgMark height={size * 1.45} />
      <div style={{ ...display, fontSize: size, color: BRAND.hueso, lineHeight: 1 }}>MUTE</div>
    </div>
  );
}

/** Onda de barras: las primeras `played` (0–1) en naranja, el resto gris. */
export function OgWave({
  seed,
  bars,
  width,
  height,
  played = 0.32,
}: {
  seed: string;
  bars: number;
  width: number;
  height: number;
  played?: number;
}) {
  const wave = seededWave(seed, bars);
  const gap = 3;
  const w = (width - gap * (bars - 1)) / bars;
  return (
    <div style={{ display: "flex", alignItems: "center", gap, width, height }}>
      {wave.map((v, i) => (
        <div
          key={i}
          style={{
            width: w,
            height: Math.max(4, v * height),
            background: i / bars < played ? BRAND.naranja : BRAND.grisOnda,
            borderRadius: 1,
          }}
        />
      ))}
    </div>
  );
}

/** Tapa tipográfica (para temas sin portada): género y BPM arriba, título y onda. */
export function OgTypeCover({
  seed,
  title,
  style,
  bpm,
  size,
}: {
  seed: string;
  title: string;
  style: string | null;
  bpm: number | null;
  size: number;
}) {
  const fs = fitTitle(title, size * 0.86, size * 0.15, 3);
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: size,
        height: size,
        padding: size * 0.07,
        background: BRAND.grafito,
        border: "1px solid #2D2A25",
        borderRadius: 10,
      }}
    >
      <div style={{ ...mono, display: "flex", justifyContent: "space-between", fontSize: size * 0.038, color: BRAND.grisTexto }}>
        <span>{(style ?? "Beat").toUpperCase()}</span>
        <span>{bpm ? `${bpm} BPM` : ""}</span>
      </div>
      <div style={{ ...display, display: "flex", fontSize: fs, lineHeight: 1.02, color: BRAND.hueso }}>
        {title.length > 48 ? `${title.slice(0, 46)}…` : title}
      </div>
      <OgWave seed={seed} bars={22} width={size * 0.86} height={size * 0.16} played={0.45} />
    </div>
  );
}

export function OgTag({ children }: { children: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        height: 40,
        padding: "0 14px",
        border: `1.5px solid ${BRAND.grisOnda}`,
        borderRadius: 4,
        color: "#E3DCCB",
        fontSize: 20,
        fontFamily: "Instrument Sans",
        fontWeight: 500,
      }}
    >
      {children}
    </div>
  );
}

/** Pie de la tarjeta: dirección del sitio y la invitación en naranja. */
export function OgFooter({ cta }: { cta: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", width: "100%" }}>
      <span style={{ ...mono, fontSize: 20, color: BRAND.grisTexto }}>{SITE_HOST}</span>
      <span style={{ fontFamily: "Instrument Sans", fontWeight: 600, fontSize: 22, color: BRAND.naranja }}>{cta}</span>
    </div>
  );
}

export { display as ogDisplay, mono as ogMono };
