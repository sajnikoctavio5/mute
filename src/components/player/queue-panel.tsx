"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { PanelRightClose } from "lucide-react";

import { usePlayer } from "@/components/player/player-provider";
import { QueueList } from "@/components/player/queue-sheet";

/*
  Cola visible en la compu: un panel fijo a la derecha con lo que suena y lo que sigue,
  que se reordena arrastrando. Se abre y se cierra con el botón de la cola del reproductor
  y se acuerda de cómo lo dejaste.
*/

const KEY = "mute:cola-visible";
const LG = "(min-width: 1024px)";

type QueuePanelState = {
  /** Hay tema sonando, es compu y el panel está abierto. */
  visible: boolean;
  isDesktop: boolean;
  toggle: () => void;
};

function subscribeLg(cb: () => void) {
  const mq = window.matchMedia(LG);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function readOpen() {
  try {
    return typeof window === "undefined" || localStorage.getItem(KEY) !== "0";
  } catch {
    return true; // sin localStorage: queda abierto
  }
}

const Ctx = createContext<QueuePanelState>({ visible: false, isDesktop: false, toggle: () => {} });

export function QueuePanelProvider({ children }: { children: ReactNode }) {
  const { current } = usePlayer();
  const [open, setOpen] = useState(readOpen);
  const isDesktop = useSyncExternalStore(subscribeLg, () => window.matchMedia(LG).matches, () => false);

  const toggle = useCallback(() => {
    setOpen((o) => {
      try {
        localStorage.setItem(KEY, o ? "0" : "1");
      } catch {
        /* no pasa nada */
      }
      return !o;
    });
  }, []);

  const value = useMemo(
    () => ({ visible: !!current && isDesktop && open, isDesktop, toggle }),
    [current, isDesktop, open, toggle],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useQueuePanel() {
  return useContext(Ctx);
}

/** El panel en sí (solo compu). */
export function QueuePanel() {
  const { visible, toggle } = useQueuePanel();
  const { upNext } = usePlayer();

  return (
    <AnimatePresence>
      {visible && (
        <motion.aside
          key="cola"
          aria-label="Cola"
          initial={{ x: 24, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 24, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="fixed top-0 right-0 z-30 hidden w-queue flex-col border-l border-border bg-card/95 backdrop-blur-md lg:flex"
          style={{ bottom: "var(--mini-player-h)" }}
        >
          <header className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-baseline gap-2">
              <h2 className="font-display-expanded text-lg">Cola</h2>
              <span className="data text-[11px] text-muted-foreground">
                {upNext.length ? `${upNext.length} ${upNext.length === 1 ? "tema" : "temas"}` : ""}
              </span>
            </div>
            <button
              type="button"
              onClick={toggle}
              aria-label="Ocultar la cola"
              className="flex size-8 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-elevated hover:text-foreground"
            >
              <PanelRightClose className="size-4" strokeWidth={1.5} />
            </button>
          </header>
          <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
            <QueueList compact />
            <p className="px-1 text-xs text-muted-foreground">Arrastrá desde las rayitas para cambiar el orden.</p>
          </div>
        </motion.aside>
      )}
    </AnimatePresence>
  );
}
