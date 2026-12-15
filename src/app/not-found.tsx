import Link from "next/link";
import { VolumeX } from "lucide-react";

import { BackButton } from "@/components/mute/back-button";
import { Logo } from "@/components/mute/logo";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-6 px-gutter py-16">
      <Logo />
      <div className="flex items-center gap-4">
        <span aria-hidden className="font-display-expanded text-outline text-index">
          404
        </span>
        <VolumeX aria-hidden className="size-12 text-primary sm:size-16" strokeWidth={1.25} />
      </div>
      <h1 className="font-display-expanded text-title">
        Este tema está <span className="text-primary">muteado</span>
      </h1>
      <p className="max-w-md text-lead text-muted-foreground">
        La página que buscás no suena por ningún lado: o la bajaron, o el link vino con el volumen en cero.
      </p>
      {/* Medidor plano: acá no hay señal */}
      <div aria-hidden className="data flex items-center gap-3 text-[11px] tracking-[0.2em] text-muted-foreground uppercase">
        <span className="h-[3px] w-24 rounded-full bg-primary" />
        −∞ dB · sin señal
      </div>
      <div className="flex flex-wrap gap-2">
        <BackButton />
        <Button asChild variant="outline">
          <Link href="/">Ir al inicio</Link>
        </Button>
      </div>
    </main>
  );
}
