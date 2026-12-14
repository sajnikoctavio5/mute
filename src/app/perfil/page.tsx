"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { CloudDownload, Disc3, ListMusic, Mic2, User } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ProfilePageSkeleton as ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { Button } from "@/components/ui/button";

/**
 * /perfil lleva a tu perfil público. Sin cuenta no te echa: muestra un perfil en gris
 * con lo que podés hacer igual y, al final, la opción de crear tu cuenta.
 */
export default function MiPerfilPage() {
  const router = useRouter();
  const { ready, session, me } = useAccountGate();

  useEffect(() => {
    if (!ready) return;
    if (me) router.replace(`/u/${me.username}`);
    else if (session) router.replace("/perfil/completar");
  }, [ready, session, me, router]);

  if (!ready || session) return <ScreenSkeleton />;

  return (
    <>
      <TopBar title="Perfil" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-gutter pt-6 pb-12 lg:max-w-[935px] lg:pt-10">
        <header className="flex items-center gap-5 lg:gap-12 lg:px-8">
          <span
            aria-hidden
            className="flex size-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-wave bg-card text-wave lg:size-36"
          >
            <User className="size-12 lg:size-16" strokeWidth={1} />
          </span>
          <div className="flex min-w-0 flex-col gap-2">
            <h1 className="font-display-expanded text-[1.75rem] leading-none text-muted-foreground lg:text-[2.25rem]">Sin perfil</h1>
            <p className="text-sm text-muted-foreground">
              Todavía no tenés cuenta. Igual podés escuchar todo, editar los temas para practicar arriba y cargar tus temas.
            </p>
          </div>
        </header>

        <section className="grid gap-3 sm:grid-cols-3" aria-label="Lo que podés hacer sin cuenta">
          <Link href="/" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 transition-colors hover:border-wave">
            <Disc3 className="size-5 text-primary" strokeWidth={1.5} />
            <span className="font-semibold">Escuchar</span>
            <span className="text-xs text-muted-foreground">Todo el feed, el ranking y los perfiles.</span>
          </Link>
          <Link href="/guardados" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 transition-colors hover:border-wave">
            <CloudDownload className="size-5 text-primary" strokeWidth={1.5} />
            <span className="font-semibold">Guardados</span>
            <span className="text-xs text-muted-foreground">Los temas que guardaste para escuchar sin internet.</span>
          </Link>
          <Link href="/subir" className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4 transition-colors hover:border-wave">
            <Mic2 className="size-5 text-primary" strokeWidth={1.5} />
            <span className="font-semibold">Cargar un tema</span>
            <span className="text-xs text-muted-foreground">Lo armás sin cuenta; la cuenta se pide al publicar.</span>
          </Link>
        </section>

        <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <ListMusic className="mt-0.5 size-5 shrink-0 text-muted-foreground" strokeWidth={1.5} />
            <p className="text-sm text-muted-foreground">
              Con una cuenta publicás tus temas, armás playlists, das likes, comentás y te encuentran productores y cantantes. Es gratis.
            </p>
          </div>
          <div className="flex shrink-0 gap-2">
            <Button asChild>
              <Link href="/entrar?modo=crear">Crear cuenta</Link>
            </Button>
            <Button variant="outline" asChild>
              <Link href="/entrar">Entrar</Link>
            </Button>
          </div>
        </section>
      </main>
    </>
  );
}
