"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";

import { clearOfflineApiCache } from "@/components/layout/service-worker";
import { Logo } from "@/components/mute/logo";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { PROFILE_COLUMNS } from "@/lib/queries";
import { supabase } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

/** Para qué se pidió la cuenta: cambia el texto de la hoja. */
export type GateReason =
  | "subir"
  | "postear"
  | "perfil"
  | "comentar"
  | "calificar"
  | "like"
  | "seguir"
  | "contactar"
  | "denunciar"
  | "responder"
  | "notificaciones"
  | "mensajes"
  | "comprar"
  | "cobrar"
  | "playlist"
  | "descargar"
  | "ia"
  | "historia";

const copy: Record<GateReason, string> = {
  subir: "Para publicar tu tema necesitás una cuenta. Es gratis y tardás un minuto. Lo que cargaste queda guardado: cuando entres, lo publicás con un toque.",
  postear: "Para publicar en el tablón necesitás una cuenta. Tu posteo queda guardado: cuando entres, lo publicás con un toque.",
  perfil: "Creá tu perfil para que te encuentren productores y cantantes.",
  comentar: "Para dejar feedback necesitás una cuenta.",
  calificar: "Para calificar temas necesitás una cuenta.",
  like: "Para guardar lo que te gusta necesitás una cuenta.",
  seguir: "Para seguir a alguien necesitás una cuenta.",
  contactar: "Para ver los contactos necesitás una cuenta.",
  denunciar: "Para denunciar contenido necesitás una cuenta.",
  responder: "Para postularte necesitás una cuenta.",
  notificaciones: "Con una cuenta te avisamos cuando alguien escucha, comenta o te sigue.",
  mensajes: "Para mandar y recibir mensajes necesitás una cuenta.",
  comprar: "Para comprar beats necesitás una cuenta. Así quedan guardados para descargarlos cuando quieras.",
  cobrar: "Para cobrar tus beats con Mercado Pago necesitás una cuenta.",
  playlist: "Para armar tus playlists necesitás una cuenta.",
  descargar: "Para descargar temas necesitás una cuenta.",
  historia: "Para subir una historia necesitás una cuenta. Es gratis y tardás un minuto.",
  ia: "Para usar la ayuda con IA necesitás una cuenta. Es gratis.",
};

/** Solo rutas internas ("/subir"), nunca otra página. */
export function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : null;
}

/** El ?next= de la dirección actual (adónde volver después de entrar). */
export function readNext() {
  if (typeof window === "undefined") return null;
  return safeNext(new URLSearchParams(window.location.search).get("next"));
}

type GateState = {
  session: Session | null;
  /** Ya se sabe si hay sesión (evita parpadeos al cargar). */
  ready: boolean;
  /** Mi perfil. null si no hay sesión o si todavía no lo completé. */
  me: Profile | null;
  isAdmin: boolean;
  refreshMe: () => Promise<void>;
  signOut: () => Promise<void>;
  /**
   * Corre `action` si hay sesión con perfil; si no, abre la hoja "Necesitás una cuenta".
   * Devuelve true si la acción corrió. `next`: adónde volver después de entrar (ej. "/subir").
   */
  requireAccount: (reason: GateReason, action?: () => void, next?: string) => boolean;
};

const GateContext = createContext<GateState | null>(null);

export function AccountGateProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Profile | null>(null);
  /** De qué usuario es el perfil que ya se buscó (null = sin sesión, undefined = todavía no se buscó). */
  const [meFor, setMeFor] = useState<string | null | undefined>(undefined);
  const [isAdmin, setIsAdmin] = useState(false);
  const [reason, setReason] = useState<GateReason | null>(null);
  const [next, setNext] = useState<string | null>(null);

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id;
  // Se compara con el usuario actual: si no, al recargar la página con sesión había un instante "con sesión y sin
  // perfil" y el guardián mandaba a editar el perfil.
  const meLoaded = meFor === (userId ?? null);

  const refreshMe = useCallback(async () => {
    if (!userId) {
      setMe(null);
      setIsAdmin(false);
      setMeFor(null);
      return;
    }
    const [{ data }, admin] = await Promise.all([
      supabase.from("profiles").select(PROFILE_COLUMNS).eq("id", userId).maybeSingle(),
      supabase.rpc("is_admin"),
    ]);
    setMe((data as Profile | null) ?? null);
    setIsAdmin(admin.data === true);
    setMeFor(userId);
  }, [userId]);

  useEffect(() => {
    void refreshMe();
  }, [refreshMe]);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
    clearOfflineApiCache();
    setMe(null);
    setIsAdmin(false);
  }, []);

  const requireAccount = useCallback(
    (r: GateReason, action?: () => void, after?: string) => {
      if (session && me) {
        action?.();
        return true;
      }
      setReason(r);
      setNext(safeNext(after));
      return false;
    },
    [session, me],
  );

  const value = useMemo(
    () => ({ session, ready: ready && meLoaded, me, isAdmin, refreshMe, signOut, requireAccount }),
    [session, ready, meLoaded, me, isAdmin, refreshMe, signOut, requireAccount],
  );

  const loggedInWithoutProfile = !!session && meLoaded && !me;

  return (
    <GateContext.Provider value={value}>
      {children}
      <Suspense fallback={null}>
        <ProfileGuard active={loggedInWithoutProfile} />
      </Suspense>
      <Drawer open={reason !== null} onOpenChange={(open) => !open && setReason(null)}>
        <DrawerContent className="mx-auto max-w-lg">
          <DrawerHeader className="items-start gap-4 px-gutter pt-6 text-left">
            <Logo />
            <DrawerTitle className="font-heading text-left text-title leading-none">
              {loggedInWithoutProfile ? (
                <>
                  Completá tu perfil
                </>
              ) : (
                <>
                  Necesitás una cuenta
                </>
              )}
            </DrawerTitle>
            <DrawerDescription className="text-left text-lead text-muted-foreground">
              {loggedInWithoutProfile
                ? "Antes de seguir, contanos quién sos: nombre, usuario y qué hacés."
                : reason
                  ? copy[reason]
                  : ""}
            </DrawerDescription>
          </DrawerHeader>
          <DrawerFooter className="gap-2 px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
            <Button asChild size="lg">
              <Link
                href={`${loggedInWithoutProfile ? "/perfil/completar" : "/entrar"}${next ? `?next=${encodeURIComponent(next)}` : ""}`}
                onClick={() => setReason(null)}
              >
                {loggedInWithoutProfile ? "Completar perfil" : "Entrar o crear cuenta"}
              </Link>
            </Button>
            <DrawerClose asChild>
              <Button variant="outline" size="lg">
                Seguir escuchando
              </Button>
            </DrawerClose>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </GateContext.Provider>
  );
}

const PROFILE_FREE_PATHS = ["/perfil/completar", "/clave", "/legal"];

/** Si entraste pero no completaste el perfil, te lleva a completarlo. */
function ProfileGuard({ active }: { active: boolean }) {
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (active && !PROFILE_FREE_PATHS.some((p) => pathname.startsWith(p))) {
      // Después de completar el perfil, vuelve adonde estabas (ej. a publicar el tema que dejaste cargado).
      router.replace(pathname === "/" ? "/perfil/completar" : `/perfil/completar?next=${encodeURIComponent(pathname)}`);
    }
  }, [active, pathname, router]);
  return null;
}

export function useAccountGate() {
  const ctx = useContext(GateContext);
  if (!ctx) throw new Error("useAccountGate tiene que usarse dentro de <AccountGateProvider>");
  return ctx;
}
