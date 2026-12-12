import Link from "next/link";

import { Logo } from "@/components/mute/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-gutter py-16">
      <Logo />
      <span aria-hidden className="font-display-expanded text-outline text-index">
        404
      </span>
      <h1 className="font-display-expanded text-title">
        Acá no <span className="text-primary">suena</span> nada
      </h1>
      <p className="max-w-md text-lead text-muted-foreground">
        Esta pantalla no existe o todavía la estamos armando.
      </p>
      <Button asChild className="self-start">
        <Link href="/">Volver al inicio</Link>
      </Button>
    </main>
  );
}
