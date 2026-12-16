"use client";

import {
  Canvas,
  useFrame,
  useThree,
  type ThreeEvent,
} from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { toast } from "sonner";

import { usePlayer } from "@/components/player/player-provider";
import {
  enableFx,
  fxEnabled,
  getFx,
  playNote,
  readLevel,
  setFx,
} from "@/lib/audio-fx";
import {
  BRAND,
  MARK_BARS,
  MARK_H,
  MARK_LINE,
  MARK_W,
  toneColor,
} from "@/lib/brand";

/*
  Sinte MUTE FB-1 en 3D (diseño propio de MUTE: no copia ningún sinte de marca).
  - Se gira arrastrando con el mouse; suelto, vuelve despacio a su lugar.
  - Las tres perillas cambian el tema que suena: FILTRO, ECO y VOLUMEN (arrastrá arriba/abajo).
  - Las teclas suenan con un sonido simple; también con el teclado de la compu (A a K, y W E T Y U O P).
  - La escena se dibuja solo cuando algo se mueve (no gasta batería quieta).
*/

const C = {
  body: "#1B1A17",
  top: "#23211D",
  cap: "#141310",
  line: "#2D2A25",
  white: "#E3DCCB",
  black: "#141310",
  orange: BRAND.naranja,
  bone: BRAND.hueso,
  muted: "#918B7F",
  wave: BRAND.grisOnda,
};

const WHITE = 14; // dos octavas
const WHITE_SEMI = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22]; // La menor natural desde La
const BLACK_AFTER = [0, 2, 3, 5, 6, 7, 9, 10, 12]; // blancas con negra a la derecha (patrón desde La)
const KEY_W = 0.27;
const KEYS_X0 = -((WHITE - 1) * KEY_W) / 2;
const KEYS_Z = 0.42;

// Teclado de la compu → teclas blancas (fila del medio) y negras (fila de arriba)
const PC_WHITE = ["a", "s", "d", "f", "g", "h", "j", "k", "l", "ñ"];
const PC_BLACK: Record<string, number> = {
  w: 0,
  e: 1,
  t: 3,
  y: 4,
  u: 5,
  o: 7,
  p: 8,
};

/** Hacia dónde quiere ir el giro (lo mueve el mouse; hay un solo sinte por pantalla). */
const drag = { x: 0, y: 0, dragging: false };

type Knob = { id: "filter" | "echo" | "volume"; label: string; x: number };
const KNOBS: Knob[] = [
  { id: "filter", label: "FILTRO", x: 0.55 },
  { id: "echo", label: "ECO", x: 1.15 },
  { id: "volume", label: "VOLUMEN", x: 1.75 },
];

function fontFamily() {
  if (typeof window === "undefined") return "sans-serif";
  const css = getComputedStyle(document.documentElement);
  return {
    display: css.getPropertyValue("--font-archivo").trim() || "Arial Black",
    mono: css.getPropertyValue("--font-jetbrains-mono").trim() || "monospace",
  };
}

/** Textura con texto (etiquetas del panel). */
function useLabel(
  text: string,
  opts: {
    w: number;
    h: number;
    size: number;
    color: string;
    mono?: boolean;
    stretch?: boolean;
  },
) {
  return useMemo(() => {
    const scale = 4;
    const canvas = document.createElement("canvas");
    canvas.width = opts.w * scale;
    canvas.height = opts.h * scale;
    const g = canvas.getContext("2d")!;
    const f = fontFamily();
    const family = typeof f === "string" ? f : opts.mono ? f.mono : f.display;
    g.font = `${opts.mono ? 500 : 900} ${opts.stretch ? "expanded " : ""}${opts.size * scale}px ${family}`;
    g.fillStyle = opts.color;
    g.textBaseline = "middle";
    g.textAlign = "center";
    if (opts.mono)
      (
        g as CanvasRenderingContext2D & { letterSpacing?: string }
      ).letterSpacing = `${2 * scale}px`;
    g.fillText(text, canvas.width / 2, canvas.height / 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, [text, opts.w, opts.h, opts.size, opts.color, opts.mono, opts.stretch]);
}

/** El logo B (onda que se corta) dibujado en una textura, para la placa del sinte. */
function useMarkTexture() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    const s = 3;
    canvas.width = MARK_W * s;
    canvas.height = MARK_H * s;
    const g = canvas.getContext("2d")!;
    for (const b of MARK_BARS) {
      g.fillStyle = toneColor(b.tone);
      g.fillRect(b.x * s, (MARK_H / 2 - b.h / 2) * s, b.w * s, b.h * s);
    }
    g.fillStyle = BRAND.naranja;
    g.fillRect(
      MARK_LINE.x1 * s,
      (MARK_H / 2 - MARK_LINE.thickness / 2) * s,
      (MARK_LINE.x2 - MARK_LINE.x1) * s,
      MARK_LINE.thickness * s,
    );
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }, []);
}

function Label({
  text,
  position,
  w,
  h,
  size,
  color = C.muted,
  mono = true,
}: {
  text: string;
  position: [number, number, number];
  w: number;
  h: number;
  size: number;
  color?: string;
  mono?: boolean;
}) {
  const tex = useLabel(text, { w, h, size, color, mono, stretch: !mono });
  return (
    <mesh position={position} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[w / 100, h / 100]} />
      <meshBasicMaterial map={tex} transparent toneMapped={false} />
    </mesh>
  );
}

function KnobMesh({
  knob,
  value,
  onGrab,
}: {
  knob: Knob;
  value: number;
  onGrab: (e: ThreeEvent<PointerEvent>, id: Knob["id"]) => void;
}) {
  const angle = (-135 + value * 270) * (Math.PI / 180);
  const arc = Math.max(0.001, value * 1.5 * Math.PI);
  return (
    <group position={[knob.x, 0.2, -0.38]}>
      {/* Aro de valor: gris de fondo y naranja hasta donde está la perilla */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.001, 0]}>
        <ringGeometry
          args={[
            0.2,
            0.225,
            48,
            1,
            Math.PI * 1.25 - 1.5 * Math.PI,
            1.5 * Math.PI,
          ]}
        />
        <meshBasicMaterial color={C.line} toneMapped={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
        <ringGeometry args={[0.2, 0.225, 48, 1, Math.PI * 1.25 - arc, arc]} />
        <meshBasicMaterial color={C.orange} toneMapped={false} />
      </mesh>
      <group rotation={[0, -angle, 0]}>
        <mesh
          position={[0, 0.07, 0]}
          onPointerDown={(e) => onGrab(e, knob.id)}
          onPointerOver={() => (document.body.style.cursor = "ns-resize")}
          onPointerOut={() => (document.body.style.cursor = "")}
        >
          <cylinderGeometry args={[0.15, 0.17, 0.14, 40]} />
          <meshStandardMaterial
            color="#2a2a2e"
            roughness={0.45}
            metalness={0.3}
          />
        </mesh>
        <mesh position={[0, 0.142, -0.08]}>
          <boxGeometry args={[0.025, 0.004, 0.1]} />
          <meshBasicMaterial color={C.bone} toneMapped={false} />
        </mesh>
      </group>
      <Label
        text={knob.label}
        position={[0, 0.003, 0.33]}
        w={90}
        h={18}
        size={9}
      />
    </group>
  );
}

function Keys({
  pressed,
  onPress,
}: {
  pressed: Set<number>;
  onPress: (semi: number) => void;
}) {
  return (
    <group position={[0, 0.2, KEYS_Z]}>
      {WHITE_SEMI.map((semi, i) => {
        const down = pressed.has(semi);
        return (
          <mesh
            key={`w${i}`}
            position={[KEYS_X0 + i * KEY_W, down ? -0.025 : 0, 0]}
            rotation={[down ? 0.04 : 0, 0, 0]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPress(semi);
            }}
          >
            <boxGeometry args={[KEY_W - 0.018, 0.1, 0.82]} />
            <meshStandardMaterial
              color={down ? C.orange : C.white}
              roughness={0.35}
            />
          </mesh>
        );
      })}
      {BLACK_AFTER.filter((i) => i < WHITE - 1).map((i) => {
        const semi = WHITE_SEMI[i] + 1;
        const down = pressed.has(semi);
        return (
          <mesh
            key={`b${i}`}
            position={[KEYS_X0 + (i + 0.5) * KEY_W, down ? 0.05 : 0.075, -0.15]}
            onPointerDown={(e) => {
              e.stopPropagation();
              onPress(semi);
            }}
          >
            <boxGeometry args={[KEY_W * 0.55, 0.12, 0.5]} />
            <meshStandardMaterial
              color={down ? C.orange : C.black}
              roughness={0.3}
            />
          </mesh>
        );
      })}
    </group>
  );
}

/** Vúmetro de dos columnas de LEDs: sigue el volumen real si los efectos están enchufados. */
function Meter({ playing }: { playing: boolean }) {
  const leds = useRef<THREE.MeshBasicMaterial[][]>([[], []]);
  const buffer = useMemo(() => new Uint8Array(new ArrayBuffer(256)), []);
  const { invalidate } = useThree();
  useFrame(({ clock }) => {
    let level = 0;
    if (playing) {
      level = fxEnabled()
        ? readLevel(buffer)
        : 0.45 +
          0.3 *
            Math.sin(clock.elapsedTime * 7.3) *
            Math.sin(clock.elapsedTime * 2.1);
    }
    leds.current.forEach((col, c) => {
      const lv = Math.max(0, level - c * 0.06) * 8;
      col.forEach((m, i) => {
        if (!m) return;
        const on = i < lv;
        m.color.set(on ? (i >= 6 ? C.orange : C.bone) : C.wave);
      });
    });
    if (playing) invalidate();
  });
  return (
    <group position={[-1.95, 0.2, -0.56]}>
      {[0, 1].map((c) =>
        Array.from({ length: 8 }, (_, i) => (
          <mesh
            key={`${c}-${i}`}
            position={[c * 0.16, 0.003, 0.2 - i * 0.05]}
            rotation={[-Math.PI / 2, 0, 0]}
          >
            <planeGeometry args={[0.12, 0.03]} />
            <meshBasicMaterial
              ref={(m) => {
                if (m) leds.current[c][i] = m;
              }}
              color={C.wave}
              toneMapped={false}
            />
          </mesh>
        )),
      )}
    </group>
  );
}

function Synth({
  values,
  pressed,
  playing,
  onGrab,
  onPress,
}: {
  values: Record<Knob["id"], number>;
  pressed: Set<number>;
  playing: boolean;
  onGrab: (e: ThreeEvent<PointerEvent>, id: Knob["id"]) => void;
  onPress: (semi: number) => void;
}) {
  const group = useRef<THREE.Group>(null);
  const markTex = useMarkTexture();
  const { invalidate } = useThree();

  // Gira hacia donde lo llevó el mouse; suelto, vuelve despacio a su lugar.
  useFrame(() => {
    const g = group.current;
    const t = drag;
    if (!g) return;
    if (!t.dragging) {
      t.x *= 0.92;
      t.y *= 0.92;
    }
    g.rotation.y += (t.y - g.rotation.y) * 0.15;
    g.rotation.x += (t.x - g.rotation.x) * 0.15;
    const moving =
      Math.abs(t.y - g.rotation.y) > 0.0005 ||
      Math.abs(t.x - g.rotation.x) > 0.0005 ||
      Math.abs(t.x) > 0.001 ||
      Math.abs(t.y) > 0.001;
    if (moving) invalidate();
  });

  return (
    <group ref={group}>
      {/* Cuerpo: una sola pieza baja, con tapas laterales negras y una línea naranja */}
      <mesh position={[0, 0, 0]}>
        <boxGeometry args={[4.5, 0.3, 2.05]} />
        <meshStandardMaterial color={C.body} roughness={0.6} metalness={0.2} />
      </mesh>
      <mesh position={[0, 0.152, -0.5]}>
        <boxGeometry args={[4.3, 0.01, 0.95]} />
        <meshStandardMaterial color={C.top} roughness={0.5} metalness={0.25} />
      </mesh>
      {[-2.3, 2.3].map((x) => (
        <group key={x} position={[x, 0.02, 0]}>
          <mesh>
            <boxGeometry args={[0.1, 0.36, 2.1]} />
            <meshStandardMaterial color={C.cap} roughness={0.7} />
          </mesh>
          <mesh position={[x > 0 ? 0.051 : -0.051, 0.06, 0]}>
            <boxGeometry args={[0.002, 0.03, 2.1]} />
            <meshBasicMaterial color={C.orange} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* Hueco del teclado */}
      <mesh position={[0, 0.14, KEYS_Z]}>
        <boxGeometry args={[WHITE * KEY_W + 0.08, 0.04, 0.95]} />
        <meshStandardMaterial color={C.cap} roughness={0.8} />
      </mesh>

      {/* Placa: logo y modelo */}
      <mesh position={[-1.1, 0.158, -0.52]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.62, (0.62 * MARK_H) / MARK_W]} />
        <meshBasicMaterial map={markTex} transparent toneMapped={false} />
      </mesh>
      <Label
        text="MUTE"
        position={[-0.35, 0.158, -0.58]}
        w={110}
        h={28}
        size={22}
        color={C.bone}
        mono={false}
      />
      <Label
        text="FB-1"
        position={[-0.35, 0.158, -0.4]}
        w={110}
        h={18}
        size={12}
        color={C.orange}
      />

      <Meter playing={playing} />
      {KNOBS.map((k) => (
        <group key={k.id} position={[0, -0.04, 0]}>
          <KnobMesh knob={k} value={values[k.id]} onGrab={onGrab} />
        </group>
      ))}
      <Keys pressed={pressed} onPress={onPress} />
    </group>
  );
}

/** Lo que se ve: el canvas 3D con sus controles. */
export default function Synth3D() {
  const { isPlaying } = usePlayer();
  const [values, setValues] = useState(() => {
    const f = getFx();
    return { filter: f.filter, echo: f.echo, volume: f.volume };
  });
  const [pressed, setPressed] = useState<Set<number>>(() => new Set());
  const grabbedKnob = useRef<{
    id: Knob["id"];
    startY: number;
    startValue: number;
  } | null>(null);
  const onObject = useRef(false);
  const lastPointer = useRef({ x: 0, y: 0 });
  const invalidateRef = useRef<() => void>(() => {});
  const fxTried = useRef(false);

  function press(semi: number) {
    onObject.current = true;
    playNote(semi);
    setPressed((s) => new Set(s).add(semi));
    window.setTimeout(() => {
      setPressed((s) => {
        const n = new Set(s);
        n.delete(semi);
        return n;
      });
      invalidateRef.current();
    }, 180);
    invalidateRef.current();
  }

  function grab(e: ThreeEvent<PointerEvent>, id: Knob["id"]) {
    e.stopPropagation();
    onObject.current = true;
    grabbedKnob.current = {
      id,
      startY: e.nativeEvent.clientY,
      startValue: values[id],
    };
    if (!fxTried.current) {
      fxTried.current = true;
      void enableFx().then((ok) => {
        if (!ok)
          toast("Este tema no deja aplicar efectos: las perillas solo giran.");
      });
    }
  }

  // Arrastres: perillas (arriba/abajo) o girar el sinte (cualquier lado)
  useEffect(() => {
    function move(ev: PointerEvent) {
      const k = grabbedKnob.current;
      if (k) {
        const v = Math.min(
          1,
          Math.max(0, k.startValue + (k.startY - ev.clientY) / 160),
        );
        setValues((s) => ({ ...s, [k.id]: v }));
        setFx({ [k.id]: v });
        invalidateRef.current();
        return;
      }
      const t = drag;
      if (!t.dragging) return;
      const dx = ev.clientX - lastPointer.current.x;
      const dy = ev.clientY - lastPointer.current.y;
      lastPointer.current = { x: ev.clientX, y: ev.clientY };
      t.y = Math.max(-0.9, Math.min(0.9, t.y + dx * 0.008));
      t.x = Math.max(-0.35, Math.min(0.35, t.x + dy * 0.005));
      invalidateRef.current();
    }
    function up() {
      grabbedKnob.current = null;
      drag.dragging = false;
      invalidateRef.current();
    }
    function key(ev: KeyboardEvent) {
      if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey) return;
      const el = ev.target as HTMLElement | null;
      if (
        el &&
        (el.tagName === "INPUT" ||
          el.tagName === "TEXTAREA" ||
          el.isContentEditable)
      )
        return;
      const k = ev.key.toLowerCase();
      const wi = PC_WHITE.indexOf(k);
      if (wi >= 0) return press(WHITE_SEMI[wi]);
      if (k in PC_BLACK) press(WHITE_SEMI[BLACK_AFTER[PC_BLACK[k]]] + 1);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("keydown", key);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className="relative h-[340px] w-full cursor-grab touch-none select-none active:cursor-grabbing"
      onPointerDown={(e) => {
        // Si el toque fue en una perilla o tecla, no se gira el sinte
        if (onObject.current) {
          onObject.current = false;
          return;
        }
        drag.dragging = true;
        lastPointer.current = { x: e.clientX, y: e.clientY };
      }}
    >
      <Canvas
        frameloop="demand"
        dpr={[1, 1.75]}
        camera={{ position: [0, 3.1, 3.6], fov: 36 }}
        onCreated={({ camera, invalidate }) => {
          camera.lookAt(0, -0.1, 0);
          invalidateRef.current = invalidate;
        }}
        gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
        aria-label="Sinte MUTE FB-1 en 3D"
      >
        <ambientLight intensity={0.55} />
        <directionalLight position={[2.5, 5, 3]} intensity={1.6} />
        <directionalLight
          position={[-3, 2, -2]}
          intensity={0.35}
          color={C.orange}
        />
        <Synth
          values={values}
          pressed={pressed}
          playing={isPlaying}
          onGrab={grab}
          onPress={press}
        />
      </Canvas>
      <p className="data pointer-events-none absolute bottom-2 left-1/2 w-max -translate-x-1/2 text-[10px] tracking-wider text-muted-foreground uppercase">
        Arrastrá para girar · Perillas: filtro, eco y volumen del tema que suena
        · Teclas: A a Ñ
      </p>
    </div>
  );
}
