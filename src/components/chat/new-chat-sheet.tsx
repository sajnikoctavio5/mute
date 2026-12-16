"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";

import { PeerAvatar } from "@/components/chat/peer-avatar";
import { useOpenChat } from "@/components/chat/use-open-chat";
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { searchPeople } from "@/lib/queries";
import type { ProfileLite } from "@/lib/types";

type Person = ProfileLite & { id: string };

/** Hoja "Mensaje nuevo": buscás a alguien por nombre o @usuario y se abre el chat. */
export function NewChatSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [q, setQ] = useState("");
  const [people, setPeople] = useState<Person[]>([]);
  const { open: openChat, opening } = useOpenChat();

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) return;
    let alive = true;
    const t = setTimeout(() => {
      searchPeople(term)
        .then((r) => alive && setPeople(r as unknown as Person[]))
        .catch(() => alive && setPeople([]));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="mx-auto max-w-lg">
        <DrawerHeader className="items-start gap-1 px-gutter pt-5 text-left">
          <DrawerTitle className="font-heading text-left text-xl">mensaje nuevo</DrawerTitle>
          <DrawerDescription className="text-left">Buscá por nombre o @usuario.</DrawerDescription>
        </DrawerHeader>
        <div className="flex min-h-[45vh] flex-col gap-1 px-gutter pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
          <label className="mb-2 flex h-11 items-center gap-2.5 rounded-md border border-border bg-card px-3 text-sm">
            <Search className="size-4 text-muted-foreground" strokeWidth={1.5} />
            <input
              autoFocus
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar"
              className="w-full bg-transparent outline-none placeholder:text-muted-foreground"
            />
          </label>
          {(q.trim().length >= 2 ? people : []).map((p) => (
            <button
              key={p.id}
              type="button"
              disabled={opening}
              className="flex items-center gap-3 rounded-sm px-1 py-2 text-left transition-colors hover:bg-card disabled:opacity-60"
              onClick={() => openChat(p.id)}
            >
              <PeerAvatar peer={p} className="size-11" />
              <span className="flex min-w-0 flex-col">
                <span className="truncate text-sm font-medium">{p.display_name || p.username}</span>
                <span className="truncate text-[13px] text-muted-foreground">@{p.username}</span>
              </span>
            </button>
          ))}
          {q.trim().length >= 2 && !people.length && <p className="px-1 py-3 text-sm text-muted-foreground">No encontramos a nadie con ese nombre.</p>}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
