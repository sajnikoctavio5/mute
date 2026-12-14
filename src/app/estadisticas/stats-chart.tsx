"use client";

import { useMemo, useState } from "react";

import { formatNumber } from "@/lib/format";
import type { DailyStat, StatsMetric } from "@/lib/stats";
import { cn } from "@/lib/utils";

const DAY_FMT = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", timeZone: "UTC" });
const DAY_LONG = new Intl.DateTimeFormat("es-AR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

/** "2026-12-14" → fecha en UTC (solo para mostrar el día, sin correr por zona horaria). */
const asDate = (iso: string) => new Date(`${iso}T12:00:00Z`);

/** Un número "redondo" para el tope del eje (1, 2, 5, 10, 20, 50…). */
function niceMax(n: number) {
  if (n <= 4) return 4;
  const pow = 10 ** Math.floor(Math.log10(n));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * pow >= n) return m * pow;
  return 10 * pow;
}

/**
 * Barras por día, una sola serie en naranja (sin leyenda: el título dice qué es).
 * Al pasar el mouse o tocar una columna se ve el día y el valor.
 */
export function StatsChart({ data, metric, label }: { data: DailyStat[]; metric: StatsMetric; label: string }) {
  const [active, setActive] = useState<number | null>(null);
  const values = useMemo(() => data.map((d) => d[metric]), [data, metric]);
  const max = niceMax(Math.max(0, ...values));
  const total = values.reduce((a, b) => a + b, 0);

  const W = 100; // el SVG se estira al ancho; las barras van en porcentaje
  const H = 160;
  const n = Math.max(1, data.length);
  const slot = W / n;
  const gap = n > 60 ? 0.15 : n > 20 ? 0.25 : 0.35; // separación entre barras, en proporción del lugar

  const shown = active ?? null;
  const tip = shown !== null ? data[shown] : null;

  return (
    <figure className="flex flex-col gap-3">
      <div className="flex h-5 items-baseline justify-between gap-3">
        {tip ? (
          <p className="data text-sm">
            <span className="text-muted-foreground">{DAY_LONG.format(asDate(tip.day))} · </span>
            <span className="text-foreground">
              {formatNumber(tip[metric])} {label.toLowerCase()}
            </span>
          </p>
        ) : (
          <p className="data text-sm text-muted-foreground">
            {formatNumber(total)} {label.toLowerCase()} en {data.length} días
          </p>
        )}
      </div>

      <div className="relative">
        {/* Eje Y: solo el tope y la mitad, en gris y sin protagonismo */}
        <div className="pointer-events-none absolute inset-0 flex flex-col justify-between" aria-hidden>
          {[max, max / 2, 0].map((v) => (
            <div key={v} className="flex items-center gap-2">
              <span className="data w-8 shrink-0 text-right text-[10px] text-muted-foreground">
                {formatNumber(v)}
              </span>
              <span className={cn("h-px flex-1", v === 0 ? "bg-wave" : "bg-border")} />
            </div>
          ))}
        </div>

        <svg
          viewBox={`0 0 ${W} ${H}`}
          preserveAspectRatio="none"
          className="relative ml-10 block h-40 w-[calc(100%-2.5rem)] touch-pan-y"
          role="img"
          aria-label={`${label} por día: ${formatNumber(total)} en total`}
          onPointerLeave={() => setActive(null)}
        >
          {data.map((d, i) => {
            const v = d[metric];
            const h = max > 0 ? (v / max) * H : 0;
            const x = i * slot + (slot * gap) / 2;
            const w = slot * (1 - gap);
            return (
              <g key={d.day}>
                {v > 0 && (
                  <rect
                    x={x}
                    y={H - h}
                    width={w}
                    height={h}
                    rx={Math.min(w / 2, 0.6)}
                    ry={2}
                    className={cn(
                      "transition-opacity",
                      shown === null || shown === i ? "fill-primary" : "fill-primary opacity-40",
                    )}
                  />
                )}
                {/* Zona para tocar: la columna entera, más grande que la barra */}
                <rect
                  x={i * slot}
                  y={0}
                  width={slot}
                  height={H}
                  fill="transparent"
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Eje X: primer día, mitad y hoy */}
      {data.length > 0 && (
        <div className="data ml-10 flex justify-between text-[10px] text-muted-foreground" aria-hidden>
          <span>{DAY_FMT.format(asDate(data[0].day))}</span>
          {data.length > 2 && <span>{DAY_FMT.format(asDate(data[Math.floor((data.length - 1) / 2)].day))}</span>}
          <span>{DAY_FMT.format(asDate(data[data.length - 1].day))}</span>
        </div>
      )}

      {/* Versión en tabla para lectores de pantalla */}
      <div className="sr-only">
      <table>
        <caption>{label} por día</caption>
        <thead>
          <tr>
            <th>Día</th>
            <th>{label}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{DAY_LONG.format(asDate(d.day))}</td>
              <td>{d[metric]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </figure>
  );
}
