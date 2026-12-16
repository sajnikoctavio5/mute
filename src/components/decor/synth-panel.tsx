"use client";

import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { useRef, useState, type ReactNode } from "react";

import {
  Synth3DSlot,
  useSynth3DAllowed,
} from "@/components/decor/synth-3d-slot";
import { cn } from "@/lib/utils";

/*
  Sinte decorativo (diseño propio). Con el scroll giran las perillas,
  se prenden teclas en arpegio y se mueve el vúmetro. Los textos y el botón van como children.
*/

const WHITE = 14; // dos octavas
const BLACK_AFTER = [0, 1, 3, 4, 5, 7, 8, 10, 11, 12]; // teclas blancas que tienen negra a la derecha
const ARP = [0, 2, 4, 7, 9, 11, 7, 4]; // índices de teclas blancas (arpegio de La menor)

function Knob({
  progress,
  from,
  to,
  label,
}: {
  progress: MotionValue<number>;
  from: number;
  to: number;
  label: string;
}) {
  const value = useTransform(progress, [0, 1], [from, to]);
  const rotate = useTransform(value, (v) => -135 + v * 270);
  const arc = useTransform(value, (v) => v * 0.75);
  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className="relative size-12 sm:size-14">
        <svg
          viewBox="0 0 48 48"
          className="absolute inset-0 size-full -rotate-[225deg]"
        >
          <circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            stroke="#2D2A25"
            strokeWidth="2.5"
            pathLength={1}
            strokeDasharray="0.75 1"
          />
          <motion.circle
            cx="24"
            cy="24"
            r="21"
            fill="none"
            stroke="#E4572E"
            strokeWidth="2.5"
            strokeLinecap="round"
            style={{ pathLength: arc }}
          />
        </svg>
        <motion.div
          style={{ rotate }}
          className="absolute inset-[7px] rounded-full border border-wave bg-elevated shadow-[inset_0_1px_0_#ffffff10]"
        >
          <span className="absolute top-1 left-1/2 h-2.5 w-[2px] -translate-x-1/2 rounded-full bg-foreground" />
        </motion.div>
      </div>
      <span className="data text-[9px] tracking-wider text-muted-foreground uppercase">
        {label}
      </span>
    </div>
  );
}

export function SynthPanel({
  children,
  className,
}: {
  children?: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: ref,
    offset: ["start end", "end start"],
  });
  const progress = useTransform(scrollYProgress, [0.1, 0.9], [0, 1]);
  const tilt = useTransform(scrollYProgress, [0, 0.5, 1], [6, 0, -6]);
  const [tick, setTick] = useState(3);

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (!reduce) setTick(Math.floor(p * 40));
  });

  const show3d = useSynth3DAllowed();
  const activeKey = ARP[tick % ARP.length];
  const level = (offset: number) =>
    Math.round(4 + 3.5 * Math.sin(tick * 0.9 + offset)); // 0..8 LEDs

  return (
    <div ref={ref} className={cn("[perspective:1000px]", className)}>
      <motion.div
        style={reduce || show3d ? undefined : { rotateX: tilt }}
        className="overflow-hidden rounded-lg border border-border bg-card"
      >
        {/* En compu (con mouse): el sinte en 3D, que se gira y cuyas perillas cambian el tema que suena */}
        {show3d ? (
          <div className="border-b border-border">
            <Synth3DSlot fallback={<div className="h-[340px]" />} />
          </div>
        ) : (
          /* Frente del sinte */
          <div
            aria-hidden
            className="flex flex-col gap-4 border-b border-border p-4 select-none sm:p-5"
          >
            <div className="flex items-center justify-between">
              <span className="font-display-expanded text-sm">
                MUTE <span className="text-primary">FB-1</span>
              </span>
              <div className="flex items-end gap-[3px]">
                {[0, 1.7].map((off, ch) => (
                  <div key={ch} className="flex flex-col-reverse gap-[2px]">
                    {Array.from({ length: 8 }, (_, i) => (
                      <span
                        key={i}
                        className={cn(
                          "h-[3px] w-3 rounded-[1px] transition-colors duration-100",
                          i < level(off)
                            ? i >= 6
                              ? "bg-primary"
                              : "bg-chip"
                            : "bg-wave",
                        )}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-between gap-2">
              <Knob progress={progress} from={0.2} to={0.85} label="Mezcla" />
              <Knob progress={progress} from={0.7} to={0.35} label="Melodía" />
              <Knob progress={progress} from={0.1} to={0.95} label="Drums" />
              <Knob progress={progress} from={0.5} to={0.65} label="Master" />
            </div>

            {/* Teclado */}
            <div className="relative flex h-16 overflow-hidden rounded-sm border border-border">
              {Array.from({ length: WHITE }, (_, i) => (
                <span
                  key={i}
                  className={cn(
                    "flex-1 border-r border-[#a8a8ae] last:border-r-0 transition-colors duration-100",
                    i === activeKey ? "bg-primary" : "bg-[#E3DCCB]",
                  )}
                />
              ))}
              {BLACK_AFTER.map((i) => (
                <span
                  key={i}
                  className="absolute top-0 h-[60%] rounded-b-[2px] bg-[#141310]"
                  style={{
                    left: `calc(${((i + 1) / WHITE) * 100}% - 3.2%)`,
                    width: "6.4%",
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {children && <div className="p-4 sm:p-5">{children}</div>}
      </motion.div>
    </div>
  );
}
