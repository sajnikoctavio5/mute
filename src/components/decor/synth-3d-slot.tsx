"use client";

import dynamic from "next/dynamic";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const Synth3D = dynamic(() => import("@/components/decor/synth-3d"), {
  ssr: false,
});

const QUERY =
  "(min-width: 1024px) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** true en compu con mouse y sin "reducir movimiento": ahí va el sinte 3D. En el celu, el de siempre. */
export function useSynth3DAllowed() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => false,
  );
}

/**
 * Carga el sinte 3D recién cuando aparece en pantalla (three.js pesa), y lo saca si se va lejos.
 * Mientras tanto muestra `fallback` (el sinte de siempre).
 */
export function Synth3DSlot({ fallback }: { fallback: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting),
      { rootMargin: "200px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return <div ref={ref}>{visible ? <Synth3D /> : fallback}</div>;
}
