import type { Metadata, Viewport } from "next";
import { Archivo, Instrument_Sans, JetBrains_Mono } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

import "./globals.css";
import { AppShell } from "@/components/layout/app-shell";
import { Intro, introScript } from "@/components/intro/intro";
import { sideNavScript } from "@/lib/side-nav-state";
import splashScreens from "@/lib/splash-screens.json";
import { cn } from "@/lib/utils";

// Títulos y logo: Archivo variable con eje de ancho (wdth) para usar 125% (expandido)
const archivo = Archivo({
  variable: "--font-archivo",
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  display: "swap",
});

// Texto general
const instrumentSans = Instrument_Sans({
  variable: "--font-instrument-sans",
  subsets: ["latin", "latin-ext"],
  display: "swap",
});

// Datos: BPM, tonalidad, tiempos, contadores
const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "MUTE", template: "%s · MUTE" },
  description: "Beats y voces de la escena underground argentina.",
  applicationName: "MUTE",
  // Imagen y texto que aparecen al compartir un link por WhatsApp, IG, etc.
  // En las vistas previas de Vercel apunta a la dirección de la rama, así se pueden probar las tarjetas.
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ??
      (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL
        ? `https://${process.env.VERCEL_BRANCH_URL}`
        : "https://mute-ar.vercel.app"),
  ),
  openGraph: {
    type: "website",
    siteName: "MUTE",
    locale: "es_AR",
    title: "MUTE — beats y voces del under",
    description: "Subí tus beats, recibí feedback y conectá con cantantes y productores del under.",
    // La imagen sale de app/opengraph-image.tsx; cada tema y perfil tiene la suya.
  },
  twitter: { card: "summary_large_image" },
  // iPhone: se abre a pantalla completa, sin barra de Safari, con pantalla de carga propia
  // (las imágenes de public/splash se generan con scripts/pwa-assets.mjs).
  appleWebApp: { capable: true, title: "MUTE", statusBarStyle: "black-translucent", startupImage: splashScreens },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#141310",
  colorScheme: "dark",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-AR"
      // La entrada agrega "intro-off" antes de pintar (ver components/intro)
      suppressHydrationWarning
      // MUTE es siempre oscuro: la clase "dark" activa los estilos oscuros de shadcn/ui
      className={cn("dark h-full antialiased", archivo.variable, instrumentSans.variable, jetbrainsMono.variable)}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
        <script dangerouslySetInnerHTML={{ __html: sideNavScript }} />
      </head>
      <body className="flex min-h-full flex-col bg-background font-sans text-foreground">
        <Intro />
        <AppShell>{children}</AppShell>
        {/* Visitas anónimas (sin cookies). Hay que activarlo en Vercel → proyecto → Analytics. */}
        <Analytics />
      </body>
    </html>
  );
}
