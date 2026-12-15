/*
  Vibración corta (Android y otros navegadores que tienen navigator.vibrate).
  En iPhone Safari no existe la API de vibración, y Apple cerró en iOS 26.5 el truco del interruptor
  nativo: ahí no vibra y no pasa nada. Respeta "reducir movimiento".
*/
export function haptic(pattern: number | number[] = 12) {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    /* algunos navegadores lo bloquean sin un toque reciente: no pasa nada */
  }
}
