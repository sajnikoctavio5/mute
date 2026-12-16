import { BRAND, MARK_BARS, MARK_H, MARK_LINE, MARK_W, toneColor } from "@/lib/brand";

import { IntroSkip } from "./intro-skip";

/*
  Entrada de MUTE: el sinte se prende. Se enciende el LED, suben los medidores, se dibuja la línea plana
  (el silencio) y aparece la palabra. Dura 1,3 s, va solo la primera vez por sesión y se saltea con un toque.

  Es HTML y CSS puro dibujado en el servidor: aparece desde el primer cuadro (sin parpadeo del contenido)
  y no espera a que cargue JavaScript. El script de `introScript` (en el <head>) la apaga antes de pintar
  si ya se vio en esta sesión o si el celu tiene "reducir movimiento".
*/

/** Se corre en el <head>, antes de pintar. Sin dependencias: es texto. */
export const introScript = `try{var d=document.documentElement;if(sessionStorage.getItem("mute-intro")||matchMedia("(prefers-reduced-motion: reduce)").matches){d.classList.add("intro-off")}else{sessionStorage.setItem("mute-intro","1")}}catch(e){document.documentElement.classList.add("intro-off")}`;

export function Intro() {
  const mid = MARK_H / 2;
  return (
    <div id="mute-intro" className="mute-intro" aria-hidden>
      <div className="mute-intro-row">
        <svg viewBox={`0 0 ${MARK_W} ${MARK_H}`} className="mute-intro-mark">
          {MARK_BARS.map((b, i) => (
            <rect
              key={i}
              x={b.x}
              y={mid - b.h / 2}
              width={b.w}
              height={b.h}
              fill={toneColor(b.tone)}
              style={{ animationDelay: `${160 + i * 28}ms` }}
              className="mute-intro-bar"
            />
          ))}
          <rect
            x={MARK_LINE.x1}
            y={mid - MARK_LINE.thickness / 2}
            width={MARK_LINE.x2 - MARK_LINE.x1}
            height={MARK_LINE.thickness}
            fill={BRAND.naranja}
            className="mute-intro-line"
          />
        </svg>
        <span className="mute-intro-word font-display-expanded font-black">MUTE</span>
      </div>
      <div className="mute-intro-foot panel-label">
        <span className="mute-intro-led" />
        <span>Power</span>
        <span className="mute-intro-rule" />
        <span>{BRAND.lema}</span>
      </div>
      <IntroSkip />
    </div>
  );
}
