"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bell } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { Logo } from "@/components/mute/logo";
import { getUnreadCount } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

const iconButton =
  "relative flex size-10 items-center justify-center rounded-md border border-border text-chip transition-colors hover:border-wave hover:bg-card";

/** Barra superior. En Inicio muestra el logo; en las demás, flecha para volver. */
export function TopBar({ back, title, right }: { back?: boolean; title?: string; right?: React.ReactNode }) {
  const router = useRouter();
  const { requireAccount, session } = useAccountGate();
  const uid = session?.user.id;
  const unread = useAsync(() => (uid && right === undefined ? getUnreadCount(uid) : Promise.resolve(0)), [uid, right === undefined]);
  const count = unread.data ?? 0;

  return (
    <header
      className="sticky top-0 z-30 border-b border-transparent bg-background/90 backdrop-blur-md"
      style={{ paddingTop: "env(safe-area-inset-top)" }}
    >
      <div className="mx-auto flex h-16 max-w-3xl items-center justify-between gap-3 px-gutter">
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
          <Link href="/" aria-label="MUTE, ir al inicio">
            <Logo />
          </Link>
        )}
        {title && <span className="section-label truncate">{title}</span>}
        {right ?? (
          <button
            type="button"
            aria-label={count ? `Notificaciones, ${count} sin leer` : "Notificaciones"}
            className={cn(iconButton)}
            onClick={() => requireAccount("notificaciones", () => router.push("/notificaciones"))}
          >
            <Bell className="size-[18px]" strokeWidth={1.5} />
            {count > 0 && (
              <span className="data absolute -top-1.5 -right-1.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-xs bg-primary px-1 text-[10px] font-medium text-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </button>
        )}
      </div>
    </header>
  );
}
