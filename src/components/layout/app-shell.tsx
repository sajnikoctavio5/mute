"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

import { AccountGateProvider } from "@/components/auth/account-gate";
import { BottomNav } from "@/components/layout/bottom-nav";
import { ServiceWorkerRegister } from "@/components/layout/service-worker";
import { MiniPlayer } from "@/components/player/mini-player";
import { PlayerProvider, usePlayer } from "@/components/player/player-provider";
import { Toaster } from "@/components/ui/sonner";

function Content({ children }: { children: ReactNode }) {
  const { current } = usePlayer();
  return (
    <div
      className="flex flex-1 flex-col"
      // Deja lugar abajo para la barra de navegación (y el reproductor mini si está abierto)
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

/** Todo lo que comparte la app: reproductor global, hoja de cuenta, navegación y avisos. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    // reducedMotion="user": si el celu tiene "reducir movimiento" activado, no anima
    <MotionConfig reducedMotion="user">
      <PlayerProvider>
        <AccountGateProvider>
          <Content>{children}</Content>
          <MiniPlayer />
          <BottomNav />
          <Toaster position="top-center" />
          <ServiceWorkerRegister />
        </AccountGateProvider>
      </PlayerProvider>
    </MotionConfig>
  );
}
