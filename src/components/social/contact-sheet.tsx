"use client";

import type { SVGProps } from "react";
import { ExternalLink, Music2, Phone } from "lucide-react";

/** Ícono de Instagram en línea fina (lucide ya no trae logos de marcas). */
function Instagram(props: SVGProps<SVGSVGElement> & { strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" width={24} height={24} {...props}>
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
    </svg>
  );
}

import { EmptyState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Skeleton } from "@/components/ui/skeleton";
import { getContact } from "@/lib/actions";
import { useAsync } from "@/lib/use-async";

/** Hoja inferior con las redes de contacto de una persona (solo con cuenta). */
export function ContactSheet({
  userId,
  open,
  onOpenChange,
}: {
  userId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data, loading } = useAsync(() => (open && userId ? getContact(userId) : Promise.resolve(null)), [open, userId]);

  const links = data
    ? [
        data.instagram && {
          icon: Instagram,
          label: "Instagram",
          value: `@${data.instagram}`,
          href: `https://instagram.com/${encodeURIComponent(data.instagram)}`,
        },
        data.whatsapp && {
          icon: Phone,
          label: "WhatsApp",
          value: data.whatsapp,
          href: `https://wa.me/${data.whatsapp.replace(/[^\d]/g, "")}?text=${encodeURIComponent("¡Hola! Te encontré en MUTE.")}`,
        },
        data.spotify && {
          icon: Music2,
          label: "Spotify",
          value: "Perfil de artista",
          href: /^https?:\/\//.test(data.spotify) ? data.spotify : `https://${data.spotify}`,
        },
      ].filter(Boolean) as { icon: typeof Phone; label: string; value: string; href: string }[]
    : [];

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="items-start gap-2 px-gutter pt-6 text-left">
          <DrawerTitle className="font-display-expanded text-left text-2xl">
            Contactar{data ? <span className="text-primary"> @{data.username}</span> : null}
          </DrawerTitle>
          <DrawerDescription className="text-left">Escribile directo. Buena onda y al grano.</DrawerDescription>
        </DrawerHeader>
        <div className="flex flex-col gap-2 px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          {loading ? (
            <>
              <Skeleton className="h-14 bg-elevated" />
              <Skeleton className="h-14 bg-elevated" />
            </>
          ) : links.length === 0 ? (
            <EmptyState title="Todavía no cargó ninguna red.">Probá dejándole un comentario en algún tema.</EmptyState>
          ) : (
            links.map(({ icon: Icon, label, value, href }) => (
              <Button key={label} variant="outline" size="lg" asChild className="h-14 justify-start gap-3 px-4">
                <a href={href} target="_blank" rel="noopener noreferrer">
                  <Icon strokeWidth={1.5} className="text-primary" />
                  <span className="flex flex-1 flex-col items-start leading-tight">
                    <span className="section-label text-[10px]">{label}</span>
                    <span className="truncate text-sm font-medium">{value}</span>
                  </span>
                  <ExternalLink strokeWidth={1.5} className="text-muted-foreground" />
                </a>
              </Button>
            ))
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
