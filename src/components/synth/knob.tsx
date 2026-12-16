"use client";

import { useRef } from "react";

import { cn } from "@/lib/utils";

/*
  Perilla de sinte: se gira arrastrando para arriba o abajo (o con las flechas del teclado).
  Cara plana con una línea indicadora y el recorrido marcado alrededor, como un Minimoog.
  Accesible: es un slider (role="slider") con su valor en castellano.
*/
export function Knob({
  value,
  onChange,
  label,
  valueText,
  size = 36,
  className,
}: {
  /** 0 a 1 */
  value: number;
  onChange: (v: number) => void;
  label: string;
  valueText?: string;
  size?: number;
  className?: string;
}) {
  const drag = useRef<{ y: number; v: number } | null>(null);
  // Recorrido de 270°, de las 7 a las 5 del reloj
  const angle = -135 + value * 270;
  const r = size / 2;
  const arc = (from: number, to: number) => {
    const p = (a: number) => {
      const rad = ((a - 90) * Math.PI) / 180;
      return `${r + (r - 1.5) * Math.cos(rad)} ${r + (r - 1.5) * Math.sin(rad)}`;
    };
    return `M ${p(from)} A ${r - 1.5} ${r - 1.5} 0 ${to - from > 180 ? 1 : 0} 1 ${p(to)}`;
  };

  return (
    <div className={cn("flex flex-col items-center gap-1", className)}>
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(value * 100)}
        aria-valuetext={valueText ?? `${Math.round(value * 100)} %`}
        className="relative cursor-ns-resize touch-none rounded-full outline-offset-2 select-none"
        style={{ width: size, height: size }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { y: e.clientY, v: value };
        }}
        onPointerMove={(e) => {
          if (!drag.current) return;
          onChange(Math.min(1, Math.max(0, drag.current.v + (drag.current.y - e.clientY) / 140)));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => onChange(1)}
        onWheel={(e) => onChange(Math.min(1, Math.max(0, value - Math.sign(e.deltaY) * 0.05)))}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 0.1 : 0.05;
          if (e.key === "ArrowUp" || e.key === "ArrowRight") onChange(Math.min(1, value + step));
          else if (e.key === "ArrowDown" || e.key === "ArrowLeft") onChange(Math.max(0, value - step));
          else if (e.key === "Home") onChange(0);
          else if (e.key === "End") onChange(1);
          else return;
          e.preventDefault();
        }}
      >
        <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0" aria-hidden>
          <path d={arc(-135, 135)} fill="none" stroke="var(--wave)" strokeWidth={1.5} />
          {value > 0.005 && <path d={arc(-135, angle)} fill="none" stroke="var(--chip)" strokeWidth={1.5} />}
        </svg>
        <div
          className="absolute inset-[5px] rounded-full border border-border bg-key shadow-[inset_0_-2px_0_var(--key-edge)]"
          style={{ transform: `rotate(${angle}deg)` }}
        >
          <span className="absolute top-[3px] left-1/2 h-[38%] w-[2px] -translate-x-1/2 rounded-[1px] bg-chip" />
        </div>
      </div>
      <span className="panel-label text-[9px]">{label}</span>
    </div>
  );
}
