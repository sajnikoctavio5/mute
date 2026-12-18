"use client";

import { formatNumber } from "@/lib/format";
import { getFeedbackActivity, getWeeklyGenres } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

type Async<T> = { data: T | null; loading: boolean; error: string | null };

const SEGMENTS = 20;
const DAYS = 28;

/*
  Panel "Monitor" del perfil, como el frente de un equipo de estudio:
  arriba, medidores de LEDs con los géneros de la semana en toda MUTE (#1 en naranja);
  abajo, una fila de pasos tipo caja de ritmos con las devoluciones que dio esta persona (un paso por día).
*/
export function MonitorPanel({ userId, username }: { userId: string; username: string }) {
  const genres = useAsync(() => getWeeklyGenres(), []);
  const feedback = useAsync(() => getFeedbackActivity(userId, DAYS), [userId]);

  return (
    <section aria-labelledby="monitor-title" className="flex flex-col gap-2.5">
      <h2 id="monitor-title" className="section-label">
        Monitor
      </h2>
      <div className="rounded-md border border-border bg-card px-3.5 pt-3.5 pb-4 sm:max-w-lg">
        <GenreMeters state={genres} />
        <div className="panel-rule my-4" />
        <FeedbackSteps state={feedback} username={username} />
      </div>
    </section>
  );
}

function GenreMeters({ state }: { state: Async<Awaited<ReturnType<typeof getWeeklyGenres>>> }) {
  const data = state.data;
  const max = data?.genres[0]?.count ?? 0;
  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <span className="panel-label flex items-center gap-2">
          <span aria-hidden className="size-1.5 bg-signal" />
          Géneros · 7 días
        </span>
        <span className="panel-label">{data ? `${formatNumber(data.total)} ${data.total === 1 ? "beat" : "beats"}` : ""}</span>
      </div>
      {state.loading ? (
        <div className="flex flex-col gap-2.5" aria-hidden>
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-3 rounded-sm bg-elevated" />
          ))}
        </div>
      ) : state.error ? (
        <p className="text-sm text-muted-foreground">No pudimos leer los géneros de la semana.</p>
      ) : !data || data.total === 0 ? (
        <p className="text-sm text-muted-foreground">Esta semana todavía no subió nadie.</p>
      ) : (
        <ul className="flex flex-col">
          {data.genres.map((g, k) => {
            const pct = Math.round((g.count / data.total) * 100);
            const lit = Math.max(1, Math.round((g.count / max) * SEGMENTS));
            const first = k === 0;
            return (
              <li key={g.name} className="grid h-[22px] grid-cols-[84px_1fr_34px] items-center gap-2.5">
                <span className="truncate text-[13px]">{g.name}</span>
                <span
                  role="meter"
                  aria-label={`${g.name}: ${g.count} de ${data.total}`}
                  aria-valuemin={0}
                  aria-valuemax={data.total}
                  aria-valuenow={g.count}
                  className="grid h-2 grid-cols-[repeat(20,1fr)] gap-[2px]"
                >
                  {Array.from({ length: SEGMENTS }, (_, i) => (
                    <i key={i} className={cn(i < lit ? (first ? "bg-primary" : "bg-chip") : "bg-wave")} />
                  ))}
                </span>
                <span className={cn("data text-right text-xs", first ? "text-foreground" : "text-muted-foreground")}>{pct}%</span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function FeedbackSteps({
  state,
  username,
}: {
  state: Async<Awaited<ReturnType<typeof getFeedbackActivity>>>;
  username: string;
}) {
  const data = state.data;
  const perDay = data?.perDay ?? Array.from({ length: DAYS }, () => 0);
  const weeks = [0, 1, 2, 3].map((w) => perDay.slice(w * 7, w * 7 + 7));
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="panel-label">Feedback dado · 28 días</span>
        <span className="panel-label truncate normal-case">@{username}</span>
      </div>
      {state.error ? (
        <p className="pt-1 text-sm text-muted-foreground">No pudimos leer la actividad.</p>
      ) : (
        <>
          <div className="flex items-baseline gap-2.5">
            <span className="data text-[22px] font-medium">{data ? formatNumber(data.total) : "—"}</span>
            <span className="panel-label">
              {data?.total === 1 ? "devolución" : "devoluciones"} · 1 por tema
            </span>
          </div>
          <div
            role="img"
            aria-label={data ? `${data.total} devoluciones en los últimos 28 días` : "Cargando actividad"}
            className={cn("mt-2.5 grid grid-cols-4 gap-1.5", state.loading && "opacity-50")}
          >
            {weeks.map((week, w) => (
              <div key={w} className="grid grid-cols-7 gap-[2px]">
                {week.map((n, d) => {
                  const today = w === 3 && d === 6;
                  return (
                    <i
                      key={d}
                      title={`${n} ${n === 1 ? "devolución" : "devoluciones"}`}
                      className={cn(
                        "h-[18px] rounded-[1px] border-b-2 border-key-edge",
                        n >= 2 ? "bg-chip" : n === 1 ? "bg-chip/60" : "bg-key",
                        today && "outline outline-1 outline-offset-1 outline-primary",
                      )}
                    />
                  );
                })}
              </div>
            ))}
          </div>
          <div className="mt-1.5 grid grid-cols-4 gap-1.5" aria-hidden>
            <span className="panel-label">sem 1</span>
            <span className="panel-label">sem 2</span>
            <span className="panel-label">sem 3</span>
            <span className="panel-label text-right">hoy</span>
          </div>
        </>
      )}
    </div>
  );
}
