"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Compass, House, Megaphone, Plus, User } from "lucide-react";

import { useAccountGate, type GateReason } from "@/components/auth/account-gate";
import { cn } from "@/lib/utils";

type Item = { label: string; href: string; icon: typeof House; gate?: GateReason };

const items: Item[] = [
  { label: "Inicio", href: "/", icon: House },
  // Descubrir es la lupa: arriba el buscador (/buscar), abajo filas armadas para vos.
  { label: "Descubrir", href: "/descubrir", icon: Compass },
  // Sin cuenta también se entra: la cuenta se pide recién al publicar.
  { label: "Subir", href: "/subir", icon: Plus },
  { label: "Postear", href: "/postear", icon: Megaphone },
  { label: "Perfil", href: "/perfil", icon: User },
];

/** Barra de navegación inferior (solo celu y tablet): Inicio · Descubrir · [+ Subir] · Postear · Perfil. */
export function BottomNav() {
  // La ruta actual solo se conoce en el navegador: mientras tanto se dibuja la barra sin ítem activo.
  return (
    <Suspense fallback={<NavFrame pathname={null} />}>
      <NavWithPath />
    </Suspense>
  );
}

function NavWithPath() {
  return <NavFrame pathname={usePathname()} />;
}

function NavFrame({ pathname }: { pathname: string | null }) {
  const router = useRouter();
  const { requireAccount, me } = useAccountGate();
  const myProfile = me ? `/u/${me.username}` : null;

  return (
    <nav
      aria-label="Navegación principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 backdrop-blur-md lg:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <ul className="mx-auto grid h-nav max-w-3xl grid-cols-5">
        {items.map(({ label, href: baseHref, icon: Icon, gate }) => {
          const href = baseHref === "/perfil" && myProfile ? myProfile : baseHref;
          const active =
            pathname != null &&
            (href === "/"
              ? pathname === "/"
              : pathname.startsWith(href) ||
                (baseHref === "/postear" && pathname.startsWith("/tablon")) ||
                (baseHref === "/descubrir" && pathname.startsWith("/buscar")) ||
                (baseHref === "/perfil" && pathname.startsWith("/perfil")));
          const isUpload = href === "/subir";
          const content = isUpload ? (
            <>
              {/* Tecla de caja de ritmos: cara naranja con canto más oscuro que se hunde al tocar */}
              <span className="key-face flex h-9 w-12 items-center justify-center rounded-sm border-primary-press !bg-primary text-white [border-bottom-color:var(--primary-press)] group-hover:!bg-primary-press">
                <Icon className="size-5" strokeWidth={2} />
              </span>
              <span className="sr-only">{label}</span>
            </>
          ) : (
            <>
              {/* LED de estado, como en un sinte: se prende en la sección donde estás */}
              <span
                className={cn("size-1 rounded-[1px] transition-colors", active ? "bg-primary" : "bg-transparent")}
                aria-hidden
              />
              <Icon className="size-5" strokeWidth={active ? 2 : 1.5} />
              <span className="panel-label text-[9px] tracking-[0.12em] text-inherit">{label}</span>
            </>
          );
          const className = cn(
            "group flex h-full w-full flex-col items-center justify-center gap-1 transition-colors",
            active ? "text-foreground" : "text-muted-foreground hover:text-chip",
          );

          return (
            <li key={baseHref}>
              {gate ? (
                <button
                  type="button"
                  className={className}
                  aria-label={isUpload ? "Subí tu beat" : undefined}
                  onClick={() => requireAccount(gate, () => router.push(href))}
                >
                  {content}
                </button>
              ) : (
                <Link href={href} className={className} aria-current={active ? "page" : undefined}>
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
