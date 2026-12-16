"use client";

import { useEffect } from "react";

/** Un toque (o una tecla) saltea la entrada. Al terminar la animación se saca del medio. */
export function IntroSkip() {
  useEffect(() => {
    const el = document.getElementById("mute-intro");
    const root = document.documentElement;
    if (!el || root.classList.contains("intro-off")) return;
    const off = () => root.classList.add("intro-off");
    const onEnd = (e: AnimationEvent) => {
      if (e.target === el) off();
    };
    el.addEventListener("pointerdown", off);
    el.addEventListener("animationend", onEnd);
    window.addEventListener("keydown", off, { once: true });
    return () => {
      el.removeEventListener("pointerdown", off);
      el.removeEventListener("animationend", onEnd);
      window.removeEventListener("keydown", off);
    };
  }, []);
  return null;
}
