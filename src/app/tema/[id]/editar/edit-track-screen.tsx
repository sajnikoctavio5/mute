"use client";

import Link from "next/link";
import { useParams } from "next/navigation";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { ScreenSkeleton } from "@/components/tracks/screen-skeleton";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { TrackForm } from "@/components/tracks/track-form";
import { Button } from "@/components/ui/button";
import { getTrack } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";

export function EditTrackScreen() {
  const { id } = useParams<{ id: string }>();
  const { ready, session } = useAccountGate();
  const { data: track, loading, error, reload } = useAsync(() => getTrack(id), [id]);

  if (!ready || loading) return <ScreenSkeleton />;

  return (
    <>
      <TopBar back title="Editar tema" right={<span className="size-10" />} />
      <main className="mx-auto flex w-full max-w-xl flex-col gap-8 px-gutter pt-6 pb-12">
        {error ? (
          <ErrorState message={error} onRetry={reload} />
        ) : !track || track.user_id !== session?.user.id ? (
          <EmptyState
            title="Solo podés editar tus propios temas."
            action={
              <Button variant="outline" asChild>
                <Link href={`/tema/${id}`}>Volver al tema</Link>
              </Button>
            }
          />
        ) : (
          <>
            <h1 className="font-display-expanded text-title">
              Editar <span className="text-primary">tema</span>
            </h1>
            <TrackForm track={track} />
          </>
        )}
      </main>
    </>
  );
}
