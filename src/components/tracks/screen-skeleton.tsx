import { Skeleton } from "@/components/ui/skeleton";

/**
 * Lo que se ve una fracción de segundo mientras arranca una pantalla.
 * En el celu: portada arriba y datos abajo. En compu: la misma forma que la pantalla real
 * (portada a la izquierda, datos a la derecha), así no salta al cargar.
 */
export function ScreenSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-gutter pt-20 lg:max-w-6xl lg:px-8 lg:pt-24">
      <TrackScreenSkeleton />
    </div>
  );
}

/** Esqueleto de la pantalla de un tema (va dentro de su <main>). */
export function TrackScreenSkeleton({ cover }: { cover?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-6 lg:@feed:grid lg:@feed:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:@feed:items-start lg:@feed:gap-8 lg:@split:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:@split:gap-12">
      {/* Si ya se conoce la tapa (venís del feed), se muestra enseguida: así puede "viajar" a su lugar. */}
      {cover ? (
        <div className="mx-auto w-[80%] max-w-[340px] lg:@feed:mx-0 lg:@feed:w-full lg:@feed:max-w-none">{cover}</div>
      ) : (
        <Skeleton className="aspect-square w-[80%] max-w-[340px] rounded-lg bg-card lg:@feed:w-full lg:@feed:max-w-none" />
      )}
      <div className="flex w-full flex-col items-center gap-6 lg:items-stretch lg:gap-5 lg:pt-2">
        <Skeleton className="hidden h-4 w-24 bg-card lg:block" />
        <Skeleton className="h-10 w-2/3 bg-card lg:h-14" />
        <Skeleton className="hidden h-4 w-1/3 bg-card lg:block" />
        <Skeleton className="h-24 w-full bg-card lg:h-28" />
        <div className="hidden gap-2 lg:flex">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-28 bg-card" />
          ))}
        </div>
      </div>
    </div>
  );
}

/** Esqueleto del perfil: cabecera con foto y números, y la grilla de temas. */
export function ProfileScreenSkeleton() {
  return (
    <div className="flex flex-col gap-6 lg:gap-10">
      <div className="flex items-center gap-5 lg:gap-16 lg:px-8">
        <Skeleton className="size-24 shrink-0 rounded-lg bg-card lg:size-36" />
        <div className="flex flex-1 flex-col gap-3">
          <Skeleton className="h-8 w-2/3 bg-card lg:h-10 lg:w-1/2" />
          <Skeleton className="hidden h-6 w-72 bg-card lg:block" />
          <Skeleton className="h-16 w-full bg-card lg:h-12 lg:w-2/3" />
        </div>
      </div>
      <div className="hidden grid-cols-3 gap-1 lg:grid">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <Skeleton key={i} className="aspect-square rounded-none bg-card" />
        ))}
      </div>
    </div>
  );
}

/** Para pantallas de perfil que se cargan enteras (con el ancho de la pantalla real). */
export function ProfilePageSkeleton() {
  return (
    <div className="mx-auto w-full max-w-3xl px-gutter pt-20 lg:max-w-[935px] lg:pt-24">
      <ProfileScreenSkeleton />
    </div>
  );
}
