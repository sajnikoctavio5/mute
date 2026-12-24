import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // En Vercel las variables se llaman como en la versión Vite (VITE_SUPABASE_URL / VITE_SUPABASE_KEY).
  // Si no existen las NEXT_PUBLIC_, se usan esas: así no hace falta tocar Vercel.
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.VITE_SUPABASE_URL ?? "",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? process.env.VITE_SUPABASE_KEY ?? "",
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // El Tablón se unió con Inicio (24/12/2026): los links viejos siguen andando.
  async redirects() {
    return [
      { source: "/tablon", destination: "/", permanent: true },
      { source: "/tablon/:id", destination: "/posteo/:id", permanent: true },
    ];
  },
  // El service worker no se tiene que guardar en caché, así los cambios llegan enseguida.
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        ],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
