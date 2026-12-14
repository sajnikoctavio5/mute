"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ChipButton } from "@/components/mute/tag";
import { kindIcon } from "@/components/mute/studio-icons";
import { kindLabel, PostCard } from "@/components/tracks/post-card";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { getPosts } from "@/lib/queries";
import type { Post } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { useRouter } from "next/navigation";

const KINDS = Object.keys(kindLabel) as Post["kind"][];

export default function TablonPage() {
  const router = useRouter();
  const { requireAccount } = useAccountGate();
  const [kind, setKind] = useState<Post["kind"] | null>(null);
  const [onlyOpen, setOnlyOpen] = useState(true);
  const { data, loading, error, reload } = useAsync(() => getPosts({ kind, onlyOpen }), [kind, onlyOpen]);

  return (
    <>
      <TopBar back title="Tablón" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-gutter pt-6 pb-10">
        <header className="flex flex-col gap-4">
          <h1 className="font-display-expanded text-title">
            El <span className="text-primary">tablón</span>
          </h1>
          <p className="text-lead text-muted-foreground">Buscá voz, beat o gente para armar algo. Postulate con un tema.</p>
          <Button className="self-start" onClick={() => requireAccount("postear", () => router.push("/postear"))}>
            <Plus strokeWidth={2} /> Postear
          </Button>
        </header>

        <div className="flex flex-col gap-4">
          <div className="scrollbar-none -mx-gutter flex gap-1.5 overflow-x-auto px-gutter">
            <ChipButton active={kind === null} onClick={() => setKind(null)}>
              Todos
            </ChipButton>
            {KINDS.map((k) => (
              <ChipButton key={k} active={kind === k} onClick={() => setKind(kind === k ? null : k)} className="gap-1.5">
                {(() => {
                  const Icon = kindIcon[k];
                  return <Icon className="size-3.5" />;
                })()}
                {kindLabel[k]}
              </ChipButton>
            ))}
          </div>
          <label className="flex items-center gap-3 self-start text-sm text-muted-foreground">
            <Switch checked={onlyOpen} onCheckedChange={setOnlyOpen} size="sm" />
            Solo abiertos
          </label>
        </div>

        {loading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-40 rounded-lg bg-card" />
            ))}
          </div>
        ) : error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !data?.length ? (
          <EmptyState
            title={kind || onlyOpen ? "No hay posteos con esos filtros." : "El tablón está vacío."}
            action={
              <Button variant="outline" onClick={() => requireAccount("postear", () => router.push("/postear"))}>
                Sé el primero en postear
              </Button>
            }
          />
        ) : (
          <div className="flex flex-col gap-3">
            {data.map((p, i) => (
              <PostCard key={p.id} post={p} index={i} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
