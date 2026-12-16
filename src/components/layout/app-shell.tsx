"use client";

import type { ReactNode } from "react";
import { MotionConfig } from "framer-motion";

import { AccountGateProvider } from "@/components/auth/account-gate";
import { MessageToasts } from "@/components/chat/message-toasts";
import { BottomNav } from "@/components/layout/bottom-nav";
import { SideNav } from "@/components/layout/side-nav";
import { ServiceWorkerRegister } from "@/components/layout/service-worker";
import { MiniPlayer } from "@/components/player/mini-player";
import { QueuePanel, QueuePanelProvider, useQueuePanel } from "@/components/player/queue-panel";
import { PlaylistPickerProvider } from "@/components/playlists/playlist-picker";
import { PlayerProvider, usePlayer } from "@/components/player/player-provider";
import { Toaster } from "@/components/ui/sonner";
import { cn } from "@/lib/utils";

function Content({ children }: { children: ReactNode }) {
  const { current } = usePlayer();
  const queue = useQueuePanel();
  return (
    <div
      // Con la cola abierta en la compu, el contenido se corre para no quedar tapado.
      // Es un contenedor (@container): las pantallas acomodan su diseño de compu según el lugar que queda.
      className={cn("@container flex flex-1 flex-col transition-[padding] duration-300 lg:pl-sidebar", queue.visible && "lg:pr-queue")}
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
            <QueuePanelProvider>
              <Content>{children}</Content>
              <SideNav />
              <QueuePanel />
              <MiniPlayer />
              <BottomNav />
              <Toaster position="top-center" />
              <ServiceWorkerRegister />
              <MessageToasts />
            </QueuePanelProvider>
          </PlaylistPickerProvider>
        </AccountGateProvider>
      </PlayerProvider>
    </MotionConfig>
  );
}
