"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

import { AccountGateProvider } from "@/components/auth/account-gate";
import { BottomNav } from "@/components/layout/bottom-nav";
import { SideNav } from "@/components/layout/side-nav";
import { ServiceWorkerRegister } from "@/components/layout/service-worker";
import { MiniPlayer } from "@/components/player/mini-player";
import { PlaylistPickerProvider } from "@/components/playlists/playlist-picker";
import { PlayerProvider, usePlayer } from "@/components/player/player-provider";
import { Toaster } from "@/components/ui/sonner";

function Content({ children }: { children: ReactNode }) {
  const { current } = usePlayer();
  return (
    <div
      className="flex flex-1 flex-col lg:pl-sidebar"
      // Deja lugar abajo para la barra de navegación (y el reproductor mini si está abierto).
      // En compu deja lugar a la izquierda para la barra lateral.
      style={{
        paddingBottom: current
          ? "calc(var(--nav-h) + var(--mini-player-h) + env(safe-area-inset-bottom) + 1.5rem)"
          : "calc(var(--nav-h) + env(safe-area-inset-bottom) + 1.5rem)",
      }}
    >
      {children}
    </div>
  );
}

/**
 * Todo lo que comparte la app: reproductor global, hoja de cuenta, navegación y avisos.
 * Celu: barra de navegación abajo. Compu (1024 px o más): barra lateral a la izquierda.
 */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    // reducedMotion="user": si el celu tiene "reducir movimiento" activado, no anima
    <MotionConfig reducedMotion="user">
      <PlayerProvider>
        <AccountGateProvider>
          <PlaylistPickerProvider>
            <Content>{children}</Content>
            <SideNav />
            <MiniPlayer />
            <BottomNav />
            <Toaster position="top-center" />
            <ServiceWorkerRegister />
          </PlaylistPickerProvider>
        </AccountGateProvider>
      </PlayerProvider>
    </MotionConfig>
  );
}
