"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, MessageCircle, Search, ShoppingCart } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { Logo } from "@/components/mute/logo";
import { useCartCount } from "@/lib/cart";
import { useActivity } from "@/lib/activity";
import { cn } from "@/lib/utils";

const iconButton =
  "relative -mx-2 flex size-10 items-center justify-center rounded-md text-chip transition-colors hover:bg-card";

/**
 * Barra superior. En Inicio muestra el logo; en las demás, flecha para volver.
 * En compu el logo y las notificaciones ya están en la barra lateral: en Inicio aparece un buscador.
 */
export function TopBar({ back, title, right }: { back?: boolean; title?: string; right?: React.ReactNode }) {
  const router = useRouter();
  const { requireAccount, session } = useAccountGate();
  const uid = session?.user.id;
  const activity = useActivity(right === undefined ? uid : null);
  const count = activity.notifications;
  const messages = activity.messages;
  const cartCount = useCartCount();

  return (
    <header
      className="sticky top-0 z-30 border-b border-transparent bg-background/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="relative mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-gutter lg:max-w-none lg:px-8">
        {back ? (
          <button
            type="button"
            aria-label="Volver"
            className={iconButton}
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          >
            <ArrowLeft className="size-5" strokeWidth={1.5} />
          </button>
        ) : (
          <>
            <Link href="/" aria-label="MUTE, ir al inicio" className="lg:hidden">
              <Logo />
            </Link>
            <Link
              href="/buscar"
              className="hidden h-10 w-full max-w-md items-center gap-2.5 rounded-md border border-border bg-card px-3 text-sm text-muted-foreground transition-colors hover:border-wave lg:flex"
            >
              <Search className="size-4" strokeWidth={1.5} />
              Buscar temas, gente, géneros o BPM
            </Link>
          </>
        )}
        {title && (
          <span
            className={cn(
              "section-label truncate py-1 leading-normal",
              back && "pointer-events-none absolute inset-x-0 mx-auto w-fit max-w-[50%] lg:static lg:mx-0 lg:max-w-none",
            )}
          >
            {title}
          </span>
        )}
        {right ?? (
          <div className="flex items-center gap-2 lg:hidden">
          {cartCount > 0 && (
            <Link href="/carrito" aria-label={`Carrito, ${cartCount} en total`} className={iconButton}>
              <ShoppingCart className="size-[18px]" strokeWidth={1.5} />
              <span className="data absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-chip px-1 text-[10px] font-medium text-background">
                {cartCount > 99 ? "99+" : cartCount}
              </span>
            </Link>
          )}
          <button
            type="button"
            aria-label={count ? `Notificaciones, ${count} sin leer` : "Notificaciones"}
            className={iconButton}
            onClick={() => requireAccount("notificaciones", () => router.push("/notificaciones"))}
          >
            <Bell className="size-5" strokeWidth={1.5} />
            {count > 0 && (
              <span className="data absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
          <button
            type="button"
            aria-label={messages ? `Mensajes, ${messages} sin leer` : "Mensajes"}
            className={iconButton}
            onClick={() => requireAccount("mensajes", () => router.push("/mensajes"))}
          >
            <MessageCircle className="size-5" strokeWidth={1.5} />
            {messages > 0 && (
              <span className="data absolute top-1 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                {messages > 99 ? "99+" : messages}
              </span>
            )}
          </button>
          </div>
        )}
      </div>
    </header>
  );
}
