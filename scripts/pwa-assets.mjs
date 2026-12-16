// Genera los íconos de la app y las pantallas de carga del iPhone con los colores de src/lib/brand.ts.
// Uso: node scripts/pwa-assets.mjs   (necesita Playwright con Chromium y salida a internet para la fuente Archivo)
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";

import {
  BRAND, MARK_BARS, MARK_BARS_COMPACT, MARK_H, MARK_LINE, MARK_LINE_COMPACT, MARK_W, MARK_W_COMPACT, toneColor,
} from "../src/lib/brand.ts";

const rect = (b) => `<rect x="${b.x}" y="${(MARK_H - b.h) / 2}" width="${b.w}" height="${b.h}" fill="${toneColor(b.tone)}"/>`;
const svg = (bars, line, w) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${MARK_H}">${bars.map(rect).join("")}` +
  `<rect x="${line.x1}" y="${(MARK_H - line.thickness) / 2}" width="${line.x2 - line.x1}" height="${line.thickness}" fill="${BRAND.naranja}"/></svg>`;
const compact = svg(MARK_BARS_COMPACT, MARK_LINE_COMPACT, MARK_W_COMPACT);
const full = svg(MARK_BARS, MARK_LINE, MARK_W);

const page = (body) => `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@125,700&display=block">
<style>html,body{margin:0;height:100%;background:${BRAND.carbon}}
body{display:flex;align-items:center;justify-content:center}
svg{display:block}</style></head><body>${body}</body></html>`;

// Ícono: la marca corta ocupa `scale` del ancho (la máscara de Android necesita aire: zona segura del 80 %)
const icon = (scale) => page(`<div style="width:${scale * 100}%">${compact.replace("<svg ", '<svg width="100%" ')}</div>`);

// Pantalla de carga: marca + palabra MUTE, como el logo
const splash = (w) => page(`<div style="display:flex;align-items:center;gap:${w * 0.035}px">
  <div style="width:${w * 0.3}px">${full.replace("<svg ", '<svg width="100%" ')}</div>
  <span style="font-family:Archivo;font-stretch:125%;font-weight:700;font-size:${w * 0.105}px;letter-spacing:-0.02em;color:${BRAND.hueso};line-height:1">MUTE</span>
</div>`);

// iPhone: ancho × alto en puntos y densidad (de los más nuevos a los más viejos)
const IPHONES = [
  [440, 956, 3], [420, 912, 3], [402, 874, 3], [430, 932, 3], [393, 852, 3], [428, 926, 3],
  [390, 844, 3], [375, 812, 3], [414, 896, 3], [414, 896, 2], [414, 736, 3], [375, 667, 2],
];

// Playwright viene instalado global en la máquina donde se corre (no es dependencia del proyecto)
const { chromium } = createRequire(import.meta.url)("playwright");
const browser = await chromium.launch();
const shot = async (html, w, h, dpr, path) => {
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await p.setContent(html, { waitUntil: "networkidle" });
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path });
  await p.close();
};

mkdirSync("public/icons", { recursive: true });
mkdirSync("public/splash", { recursive: true });
for (const [size, file, scale] of [
  [512, "public/icons/icon-512.png", 0.62],
  [192, "public/icons/icon-192.png", 0.62],
  [48, "public/icons/favicon-48.png", 0.78],
  [512, "public/icons/maskable-512.png", 0.5],
  [180, "public/icons/apple-touch-icon.png", 0.62],
  [180, "src/app/apple-icon.png", 0.62],
  [192, "src/app/icon.png", 0.62],
]) await shot(icon(scale), size, size, 1, file);

const startup = [];
for (const [w, h, dpr] of IPHONES) {
  const url = `/splash/iphone-${w * dpr}x${h * dpr}.png`;
  await shot(splash(w), w, h, dpr, `public${url}`);
  startup.push({
    url,
    media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
  });
}
writeFileSync("src/lib/splash-screens.json", JSON.stringify(startup, null, 2) + "\n");
await browser.close();
console.log(`listo: 7 íconos y ${startup.length} pantallas de carga`);
