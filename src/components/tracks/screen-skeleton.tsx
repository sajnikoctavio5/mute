import { Skeleton } from "@/components/ui/skeleton";

/** Lo que se ve una fracción de segundo mientras arranca una pantalla. */
export function ScreenSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-gutter pt-20">
      <Skeleton className="aspect-square w-[80%] max-w-[340px] self-center rounded-lg bg-card" />
      <Skeleton className="h-10 w-2/3 bg-card" />
      <Skeleton className="h-24 w-full bg-card" />
    </div>
  );
}
