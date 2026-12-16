/*
  Menú lateral de compu achicado (solo íconos) o abierto (con nombres).
  La elección se guarda en el navegador. El script del <head> pone la clase "nav-mini" en <html>
  antes de pintar, así no salta al cargar. Todo lo visual sale de esa clase (ver globals.css).
*/

const KEY = "mute-nav";
export const NAV_MINI_CLASS = "nav-mini";

/** Se corre en el <head>, antes de pintar. Sin dependencias: es texto. */
export const sideNavScript = `try{if(localStorage.getItem("${KEY}")==="mini"){document.documentElement.classList.add("${NAV_MINI_CLASS}")}}catch(e){}`;

export function isNavMini(): boolean {
  return typeof document !== "undefined" && document.documentElement.classList.contains(NAV_MINI_CLASS);
}

export function setNavMini(mini: boolean) {
  document.documentElement.classList.toggle(NAV_MINI_CLASS, mini);
  try {
    if (mini) localStorage.setItem(KEY, "mini");
    else localStorage.removeItem(KEY);
  } catch {
    // Modo incógnito o sin espacio: igual cambia en esta visita.
  }
}
