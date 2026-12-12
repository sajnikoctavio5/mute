import type { MetadataRoute } from "next";

/** Datos para instalar MUTE como app en el celu (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MUTE — beats y voces del under",
    short_name: "MUTE",
    description: "Subí tus beats, encontrá la voz que buscabas y recibí feedback real de la escena.",
    lang: "es-AR",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#121212",
    theme_color: "#121212",
    categories: ["music", "social"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Subir beat", url: "/subir", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Guardados", url: "/guardados", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
