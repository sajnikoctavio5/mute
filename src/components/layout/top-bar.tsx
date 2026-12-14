"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell, MoreHorizontal, Search, Sparkles } from "lucide-react";

import { useAiHelp } from "@/components/ai/ai-help";

import { useAccountGate } from "@/components/auth/account-gate";
import { Logo } from "@/components/mute/logo";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { getUnreadCount } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";

const iconButton =
  "relative flex size-10 items-center justify-center rounded-md border border-border text-chip transition-colors hover:border-wave hover:bg-card";

/**
 * Barra superior. En Inicio muestra el logo; en las demás, flecha para volver.
 * En compu el logo y las notificaciones ya están en la barra lateral: en Inicio aparece un buscador.
 */
export function TopBar({ back, title, right }: { back?: boolean; title?: string; right?: React.ReactNode }) {
  const router = useRouter();
  const { requireAccount, session } = useAccountGate();
  const ayuda = useAiHelp();
  const uid = session?.user.id;
  const unread = useAsync(() => (uid && right === undefined ? getUnreadCount(uid) : Promise.resolve(0)), [uid, right === undefined]);
  const count = unread.data ?? 0;

  return (
    <header
      className="sticky top-0 z-30 border-b border-transparent bg-background/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-gutter lg:max-w-none lg:px-8">
        {back ? (
          <button
            type="button"
            aria-label="Volver"
            className={iconButton}
            onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}
          >
            <ArrowLeft className="size-[18px]" strokeWidth={1.5} />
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
        {title && <span className="section-label truncate">{title}</span>}
        {right ?? (
          <div className="flex items-center gap-2 lg:hidden">
            <button
              type="button"
              aria-label={count ? `Notificaciones, ${count} sin leer` : "Notificaciones"}
              className={iconButton}
              onClick={() => requireAccount("notificaciones", () => router.push("/notificaciones"))}
            >
              <Bell className="size-[18px]" strokeWidth={1.5} />
              {count > 0 && (
                <span className="data absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </button>
            {/* En el celu, los 3 puntitos: por ahora con la ayuda con IA */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button type="button" aria-label="Más opciones" className={iconButton}>
                  <MoreHorizontal className="size-[18px]" strokeWidth={1.5} />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-48">
                <DropdownMenuItem onClick={ayuda.open}>
                  <Sparkles strokeWidth={1.5} /> Ayuda con IA
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
      </div>
    </header>
  );
}
