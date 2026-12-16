"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Bell, Bookmark, ChartColumn, Compass, House, LayoutList, ListMusic, LogIn, Megaphone, MessageCircle, Package, Plus, Search, ShoppingCart, User, Wallet } from "lucide-react";

import { useAccountGate, type GateReason } from "@/components/auth/account-gate";
import { Logo } from "@/components/mute/logo";
import { usePlayer } from "@/components/player/player-provider";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useCartCount } from "@/lib/cart";
import { useActivity } from "@/lib/activity";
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
  { label: "Buscar", href: "/buscar", icon: Search },
  { label: "Tablón", href: "/tablon", icon: LayoutList },
  { label: "Notificaciones", href: "/notificaciones", icon: Bell, gate: "notificaciones" },
  { label: "Mensajes", href: "/mensajes", icon: MessageCircle, gate: "mensajes" },
  { label: "Playlists", href: "/playlists", icon: ListMusic, gate: "playlist", also: ["/playlist/"] },
  { label: "Guardados", href: "/guardados", icon: Bookmark },
  { label: "Perfil", href: "/perfil", icon: User, also: ["/perfil"] },
  // Las páginas las arman los hilos de venta (/carrito) y de estadísticas (/estadisticas).
  { label: "Carrito", href: "/carrito", icon: ShoppingCart },
  { label: "Mis compras", href: "/compras", icon: Package, gate: "comprar" },
  { label: "Cobros", href: "/vender", icon: Wallet, gate: "cobrar" },
  { label: "Estadísticas", href: "/estadisticas", icon: ChartColumn },
];

/**
 * Barra lateral fija, solo en compu (desde 1024 px). En el celu se usa la barra de abajo.
 * Tiene todo a mano: secciones, subir y postear, y la cuenta.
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

  return (
    <aside
      aria-label="Navegación principal"
      className="fixed inset-y-0 left-0 z-40 hidden w-sidebar flex-col border-r border-border bg-background lg:flex"
    >
      <div className="flex h-16 items-center px-6">
        <Link href="/" aria-label="MUTE, ir al inicio">
          <Logo />
        </Link>
      </div>

      <div className="flex flex-col gap-2 px-4 pt-4">
        <Button className="w-full justify-start" onClick={() => router.push("/subir")}>
          <Plus strokeWidth={2} /> Subí tu beat
        </Button>
        <Button
          variant="outline"
          className="w-full justify-start"
          onClick={() => router.push("/postear")}
        >
          <Megaphone strokeWidth={1.5} /> Postear en el tablón
        </Button>
      </div>

      <nav className="mt-8 flex flex-col gap-0.5 px-4">
        <span className="section-label px-3 pb-2">Explorar</span>
        {items.map(({ label, href: baseHref, icon: Icon, gate, also }) => {
          const href = baseHref === "/perfil" && myProfile ? myProfile : baseHref;
          const active =
            pathname != null &&
            (href === "/"
              ? pathname === "/"
              : pathname.startsWith(href) || (also ?? []).some((a) => pathname.startsWith(a)));
          const className = cn(
            "relative flex h-10 w-full items-center gap-3 rounded-sm px-3 text-sm transition-colors",
            active
              ? "bg-card font-semibold text-foreground before:absolute before:top-1/2 before:left-0 before:size-1.5 before:-translate-y-1/2 before:rounded-[1px] before:bg-primary"
              : "text-muted-foreground hover:bg-card hover:text-chip",
          );
          const content = (
            <>
              <Icon className="size-[18px]" strokeWidth={active ? 2 : 1.5} />
              <span className="flex-1 text-left">{label}</span>
              {baseHref === "/carrito" && cartCount > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-chip px-1 text-[10px] font-medium text-background">
                  {cartCount > 99 ? "99+" : cartCount}
                </span>
              )}
              {baseHref === "/mensajes" && activity.messages > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                  {activity.messages > 99 ? "99+" : activity.messages}
                </span>
              )}
              {baseHref === "/notificaciones" && count > 0 && (
                <span className="data flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </>
          );
          return gate ? (
            <button key={baseHref} type="button" className={className} onClick={() => requireAccount(gate, () => router.push(href))}>
              {content}
            </button>
          ) : (
            <Link key={baseHref} href={href} className={className} aria-current={active ? "page" : undefined}>
              {content}
            </Link>
          );
        })}
      </nav>

      {/* Cuenta, abajo de todo (queda arriba del reproductor si está sonando algo) */}
      <div
        className="mt-auto flex flex-col gap-3 border-t border-border px-4 pt-4"
        style={{ paddingBottom: current ? "calc(var(--mini-player-h) + 1rem)" : "1rem" }}
      >
        {!ready ? null : me ? (
          <Link href={myProfile!} className="flex items-center gap-3 rounded-sm p-2 transition-colors hover:bg-card">
            <Avatar className="size-9 rounded-sm">
              {me.avatar_url && <AvatarImage src={me.avatar_url} alt="" className="rounded-sm object-cover" />}
              <AvatarFallback className="font-heading rounded-sm bg-elevated text-xs">
                {name.slice(0, 1).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold">{name}</span>
              <span className="truncate text-xs text-muted-foreground">@{me.username}</span>
            </div>
          </Link>
        ) : (
          <Button variant="outline" className="w-full" asChild>
            <Link href="/entrar">
              <LogIn strokeWidth={1.5} /> Entrar o crear cuenta
            </Link>
          </Button>
        )}
        <div className="flex gap-4 px-2 text-xs text-muted-foreground">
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
