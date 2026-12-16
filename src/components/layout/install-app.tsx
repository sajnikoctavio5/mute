"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { Download, MoreVertical, Share, SquarePlus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";

/*
  Instalar MUTE como app.
  - Android (Chrome): el navegador avisa con "beforeinstallprompt" y se instala con un toque.
  - iPhone (Safari): no hay botón automático; se muestran los dos pasos (Compartir → Agregar a inicio).
  Ya instalada (pantalla completa) no se muestra nada.
*/

type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

let deferred: InstallPrompt | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

// Se escucha apenas carga el código: Chrome manda el aviso una sola vez, temprano.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallPrompt;
    emit();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    emit();
  });
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

type Platform = "ios" | "android" | "other";

function detect(): { standalone: boolean; platform: Platform } {
  const nav = navigator as Navigator & { standalone?: boolean };
  const standalone = installed || window.matchMedia("(display-mode: standalone)").matches || nav.standalone === true;
  const ua = navigator.userAgent;
  // iPad con iPadOS se presenta como Mac: se reconoce por la pantalla táctil
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  return { standalone, platform: ios ? "ios" : /Android/.test(ua) ? "android" : "other" };
}

export function useInstallApp() {
  const prompt = useSyncExternalStore(subscribe, () => deferred, () => null);
  const [info, setInfo] = useState<{ standalone: boolean; platform: Platform } | null>(null);
  // Se lee después de montar: en el servidor no hay navegador
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setInfo(detect()), [prompt]);

  const install = async () => {
    if (!deferred) return false;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    deferred = null;
    emit();
    return outcome === "accepted";
  };

  return {
    ready: info !== null,
    standalone: info?.standalone ?? false,
    platform: info?.platform ?? "other",
    canPrompt: prompt !== null,
    install,
  };
}

/** Hoja con los pasos para instalar (o el botón directo en Android). */
export function InstallAppSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const app = useInstallApp();

  const steps =
    app.platform === "ios"
      ? [
          { icon: Share, text: "Tocá Compartir, abajo en Safari (el cuadrado con la flecha para arriba)." },
          { icon: SquarePlus, text: "Bajá y elegí “Agregar a inicio”. Después tocá Agregar." },
        ]
      : [
          { icon: MoreVertical, text: "Tocá los tres puntitos de Chrome, arriba a la derecha." },
          { icon: SquarePlus, text: "Elegí “Instalar app” o “Agregar a la pantalla principal”." },
        ];

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="items-start gap-2 px-gutter pt-6 text-left">
          <DrawerTitle className="font-heading text-left text-2xl">instalá MUTE</DrawerTitle>
          <DrawerDescription className="text-left">
            Queda con su ícono en el celu y se abre a pantalla completa, sin la barra del navegador.
          </DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-4 px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {app.standalone ? (
            <p className="text-sm text-muted-foreground">Ya la tenés instalada.</p>
          ) : app.canPrompt ? (
            <Button
              size="lg"
              onClick={async () => {
                if (await app.install()) onOpenChange(false);
              }}
            >
              <Download strokeWidth={1.5} /> Instalar app
            </Button>
          ) : (
            <ol className="flex flex-col divide-y divide-border border-y border-border">
              {steps.map(({ icon: Icon, text }, i) => (
                <li key={i} className="flex items-center gap-3 py-3.5">
                  <span className="data w-4 text-xs text-muted-foreground">{i + 1}</span>
                  <Icon className="size-5 shrink-0 text-primary" strokeWidth={1.5} />
                  <span className="flex-1 text-sm">{text}</span>
                </li>
              ))}
            </ol>
          )}
          {app.platform === "ios" && !app.standalone && (
            <p className="text-xs text-muted-foreground">Si no ves Compartir abajo, buscalo arriba, al lado de la dirección.</p>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

const DISMISS_KEY = "mute-install-dismissed";

/** Aviso chico en Inicio, solo en el celu y si todavía no la instaló. Se puede cerrar. */
export function InstallAppBanner() {
  const app = useInstallApp();
  const [dismissed, setDismissed] = useState(true);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setDismissed(localStorage.getItem(DISMISS_KEY) === "1");
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!app.ready || app.standalone || dismissed || app.platform === "other") return null;

  const close = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, "1");
    } catch {}
  };

  return (
    <>
      <div className="mb-6 flex items-center gap-3 border-y border-border py-3 lg:hidden">
        <span className="size-1.5 shrink-0 bg-primary" aria-hidden />
        <p className="flex-1 text-sm">
          <span className="font-semibold">Tenela como app.</span>{" "}
          <span className="text-muted-foreground">Ícono propio y pantalla completa.</span>
        </p>
        <Button size="sm" variant="outline" onClick={() => (app.canPrompt ? app.install() : setOpen(true))}>
          Instalar
        </Button>
        <button
          type="button"
          aria-label="Cerrar aviso de instalar"
          onClick={close}
          className="-mr-2 flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
        >
          <X className="size-4" strokeWidth={1.5} />
        </button>
      </div>
      <InstallAppSheet open={open} onOpenChange={setOpen} />
    </>
  );
}
