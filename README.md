# MUTE

Plataforma gratuita para el under argentino: productores y cantantes suben beats, se califican y se contactan.

Producción: https://mismo-palo.vercel.app

## Stack

- React 18 + Vite 5 (SPA, mobile-first)
- Supabase: base de datos Postgres con RLS, Auth (mail + Google) y Storage (`audio`, `covers`)
- Vercel para el hosting

## Correr en tu compu

```bash
npm install
cp .env.example .env   # completar con la URL y la publishable key de Supabase
npm run dev
```

## Estructura

```
src/
  lib.jsx      cliente de Supabase, sesión, reproductor, géneros y moods
  ui.jsx       componentes (tarjetas, reproductor mini, nav, recorte de foto, selector de tags)
  styles.css   estilos (paleta y tipografías)
  pages/       una pantalla por archivo (Feed, Track, Profile, Search, Auth, Onboarding, Upload, NewPost, Legal)
```

## Diseño

| Uso | Color |
|---|---|
| Fondo | `#121212` |
| Tarjetas / reproductor | `#1C1C1E`, borde `#2E2E32` |
| Acento (play, ondas, logo) | `#FF4D2D` |
| Acento secundario (tags, BPM) | `#E5E5EA` |
| Texto | `#F5F5F7` / `#8E8E93` |

Tipografías: Archivo (títulos, ancho expandido), Instrument Sans (texto), JetBrains Mono (datos).
