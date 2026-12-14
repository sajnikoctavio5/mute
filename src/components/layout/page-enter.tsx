"use client";

import type { ReactNode } from "react";
import { motion } from "framer-motion";

const ease = [0.22, 1, 0.36, 1] as const;

/**
 * Transición al entrar a un tema o a un perfil: la pantalla nueva entra deslizándose
 * desde la derecha (como cuando abrís algo en una app) y arriba pasa una línea naranja,
 * como el cabezal de reproducción de un DAW. Con "reducir movimiento" solo hace un fundido.
 * Se usa desde los template.tsx de /tema/[id] y /u/[username]: se vuelve a montar en cada navegación.
 */
export function PageEnter({ children }: { children: ReactNode }) {
  return (
    <>
      <motion.div
        aria-hidden
        className="pointer-events-none fixed top-0 right-0 left-0 z-50 h-[2px] origin-left bg-primary lg:left-sidebar"
        initial={{ scaleX: 0, opacity: 1 }}
        animate={{ scaleX: 1, opacity: 0 }}
        transition={{ scaleX: { duration: 0.45, ease }, opacity: { duration: 0.25, delay: 0.4 } }}
      />
      <motion.div
        className="flex flex-1 flex-col"
        initial={{ opacity: 0, x: 28 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.38, ease }}
      >
        {children}
      </motion.div>
    </>
  );
}
