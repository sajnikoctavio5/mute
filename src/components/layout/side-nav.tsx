"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Bookmark, Compass, House, LayoutList, ListMusic, LogIn, Megaphone, MessageCircle, PanelLeftClose, PanelLeftOpen, Plus, ShoppingCart, User, Wallet } from "lucide-react";

import { useAccountGate, type GateReason } from "@/components/auth/account-gate";
import { Logo } from "@/components/mute/logo";
import { usePlayer } from "@/components/player/player-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useCartCount } from "@/lib/cart";
import { useActivity } from "@/lib/activity";
import { isNavMini, setNavMini } from "@/lib/side-nav-state";
import { cn } from "@/lib/utils";

type Item = {
  label: string;
  href: string;
  icon: typeof House;
  gate?: GateReason;
  /** Otras rutas que también lo marcan como activo. */
  also?: string[];
};

const items: Item[] = [
  { label: "Inicio", href: "/", icon: House },
  { label: "Descubrir", href: "/descubrir", icon: Compass },
  { label: "Tablón", href: "/tablon", icon: LayoutList },
  { label: "Notificaciones", href: "/notificaciones", icon: Bell, gate: "notificaciones" },
  { label: "Mensajes", href: "/mensajes", icon: MessageCircle, gate: "mensajes" },
  { label: "Playlists", href: "/playlists", icon: ListMusic, gate: "playlist", also: ["/playlist/"] },
  { label: "Guardados", href: "/guardados", icon: Bookmark },
  { label: "Perfil", href: "/perfil", icon: User, also: ["/perfil"] },
  { label: "Carrito", href: "/carrito", icon: ShoppingCart },
  { label: "Cobros", href: "/vender", icon: Wallet, gate: "cobrar" },
  // Buscar vive en la barra de arriba; Estadísticas y Mis compras, en tu propio perfil.
];

/**
 * Barra lateral fija, solo en compu (desde 1024 px). En el celu se usa la barra de abajo.
 * Tiene todo a mano: secciones, subir y postear, y la cuenta.
 * Se puede achicar a solo íconos (y volver a abrir); queda guardado en el navegador.
 * El ancho y lo que se esconde salen de la clase "nav-mini" en <html> (variante `navmini:`).
 */
export function SideNav() {
  return (
    <Suspense fallback={<SideFrame pathname={null} />}>
      <SideWithPath />
    </Suspense>
  );
}

function SideWithPath() {
  return <SideFrame pathname={usePathname()} />;
}

function SideFrame({ pathname }: { pathname: string | null }) {
  const router = useRouter();
  const { requireAccount, me, session, ready } = useAccountGate();
  const { current } = usePlayer();
  const uid = session?.user.id;
  const activity = useActivity(uid);
  const count = activity.notifications;
  const cartCount = useCartCount();
  const myProfile = me ? `/u/${me.username}` : null;
  const name = me?.display_name || me?.username || "";
  // El estado real lo tiene la clase de <html> (la pone el script del <head>); esto es para el botón.
  const [mini, setMini] = useState(false);
  useEffect(() => setMini(isNavMini()), []);
  const toggle = () => {
    setNavMini(!mini);
    setMini(!mini);
  };

  return (
    <aside
      aria-label="Navegación principal"
      className="fixed inset-y-0 left-0 z-40 hidden w-sidebar flex-col overflow-x-hidden overflow-y-auto border-r border-border bg-background transition-[width] duration-300 scrollbar-none lg:flex"
    >
      <div className="flex h-16 shrink-0 items-center justify-between pr-3 pl-6 navmini:justify-center navmini:px-0">
        <Link href="/" aria-label="MUTE, ir al inicio" className="navmini:hidden">
          <Logo />
        </Link>
        <button
          type="button"
          onClick={toggle}
          aria-expanded={!mini}
          aria-label={mini ? "Abrir el menú con nombres" : "Achicar el menú a solo íconos"}
          title={mini ? "Abrir menú" : "Achicar menú"}
          className="flex size-9 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-card hover:text-chip"
        >
          <PanelLeftClose className="size-[18px] navmini:hidden" strokeWidth={1.5} />
          <PanelLeftOpen className="hidden size-[18px] navmini:block" strokeWidth={1.5} />
        </button>
      </div>

      <div className="flex flex-col gap-2 px-4 pt-4 navmini:items-center navmini:px-0">
        <Button
          className="w-full justify-start navmini:size-10 navmini:justify-center navmini:px-0"
          onClick={() => router.push("/subir")}
          aria-label="Subí tu beat"
          title="Subí tu beat"
        >
          <Plus strokeWidth={2} /> <span className="navmini:hidden">Subí tu beat</span>
        </Button>
        <Button
          variant="outline"
          className="w-full justify-start navmini:size-10 navmini:justify-center navmini:px-0"
          onClick={() => router.push("/postear")}
          aria-label="Postear en el tablón"
          title="Postear en el tablón"
        >
          <Megaphone strokeWidth={1.5} /> <span className="navmini:hidden">Postear en el tablón</span>
        </Button>
      </div>

      <nav className="mt-8 flex flex-col gap-0.5 px-4 navmini:mt-6 navmini:items-center navmini:px-0">
        <span className="section-label px-3 pb-2 navmini:hidden">Explorar</span>
        {items.map(({ label, href: baseHref, icon: Icon, gate, also }) => {
          const href = baseHref === "/perfil" && myProfile ? myProfile : baseHref;
          const active =
            pathname != null &&
            (href === "/"
              ? pathname === "/"
              : pathname.startsWith(href) || (also ?? []).some((a) => pathname.startsWith(a)));
          const className = cn(
            "relative flex h-10 w-full shrink-0 items-center gap-3 rounded-sm px-3 text-sm transition-colors navmini:w-10 navmini:justify-center navmini:px-0",
            active
              ? "bg-card font-semibold text-foreground before:absolute before:top-1/2 before:left-0 before:size-1.5 before:-translate-y-1/2 before:rounded-[1px] before:bg-primary"
              : "text-muted-foreground hover:bg-card hover:text-chip",
          );
          const content = (
            <>
              <Icon className="size-[18px]" strokeWidth={active ? 2 : 1.5} />
              <span className="flex-1 truncate text-left navmini:hidden">{label}</span>
              {baseHref === "/carrito" && cartCount > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-chip px-1 text-[10px] font-medium text-background navmini:absolute navmini:-top-0.5 navmini:-right-1 navmini:h-4 navmini:min-w-4 navmini:text-[9px]">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
              {baseHref === "/mensajes" && activity.messages > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white navmini:absolute navmini:-top-0.5 navmini:-right-1 navmini:h-4 navmini:min-w-4 navmini:text-[9px]">
                  {activity.messages > 99 ? "99+" : activity.messages}
                </span>
              )}
              {baseHref === "/notificaciones" && count > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white navmini:absolute navmini:-top-0.5 navmini:-right-1 navmini:h-4 navmini:min-w-4 navmini:text-[9px]">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </>
          );
          return gate ? (
            <button key={baseHref} type="button" className={className} title={label} aria-label={label} onClick={() => requireAccount(gate, () => router.push(href))}>
              {content}
            </button>
          ) : (
            <Link key={baseHref} href={href} className={className} title={label} aria-label={label} aria-current={active ? "page" : undefined}>
              {content}
            </Link>
          );
        })}
      </nav>

      {/* Cuenta, abajo de todo (queda arriba del reproductor si está sonando algo) */}
      <div
        className="mt-auto flex shrink-0 flex-col gap-3 border-t border-border px-4 pt-4 navmini:items-center navmini:px-0"
        style={{ paddingBottom: current ? "calc(var(--mini-player-h) + 1rem)" : "1rem" }}
      >
        {!ready ? null : me ? (
          <Link href={myProfile!} title={`@${me.username}`} className="flex items-center gap-3 rounded-sm p-2 transition-colors hover:bg-card navmini:p-1">
            <Avatar className="size-9 rounded-sm">
              {me.avatar_url && <AvatarImage src={me.avatar_url} alt="" className="rounded-sm object-cover" />}
              <AvatarFallback className="font-heading rounded-sm bg-elevated text-xs">
                {name.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col navmini:hidden">
              <span className="truncate text-sm font-semibold">{name}</span>
              <span className="truncate text-xs text-muted-foreground">@{me.username}</span>
            </div>
          </Link>
        ) : (
          <Button variant="outline" className="w-full navmini:size-10 navmini:px-0" asChild>
            <Link href="/entrar" aria-label="Entrar o crear cuenta" title="Entrar o crear cuenta">
              <LogIn strokeWidth={1.5} /> <span className="navmini:hidden">Entrar o crear cuenta</span>
            </Link>
          </Button>
        )}
        <div className="flex gap-4 px-2 text-xs text-muted-foreground navmini:hidden">
          <Link href="/beta" className="hover:text-chip">
            Beta
          </Link>
          <Link href="/legal" className="hover:text-chip">
            Legal
          </Link>
        </div>
      </div>
    </aside>
  );
}
