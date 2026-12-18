"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { MapPin, Search, X } from "lucide-react";

import { TopBar } from "@/components/layout/top-bar";
import { ChipButton } from "@/components/mute/tag";
import { toPlayerTrack } from "@/components/player/player-provider";
import { EmptyState, ErrorState, TrackCardSkeleton } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { GENRES, MOODS, mergeOptions } from "@/lib/format";
import { getUsedStylesAndMoods, peopleInCity, searchPeople, searchTracks } from "@/lib/queries";
import type { TrackKind } from "@/lib/types";
import { useAsync } from "@/lib/use-async";

const BPM_RANGES: { label: string; range: [number, number] }[] = [
  { label: "< 90", range: [40, 89] },
  { label: "90–120", range: [90, 120] },
  { label: "121–140", range: [121, 140] },
  { label: "141–160", range: [141, 160] },
  { label: "> 160", range: [161, 250] },
];

const ALL_KEYS = "todas";

/** Filtro por tipo (beat, canción terminada o sample). */
const KIND_FILTERS: { value: TrackKind; label: string }[] = [
  { value: "beat", label: "Beats" },
  { value: "cancion", label: "Canciones" },
  { value: "sample", label: "Samples" },
];

function useDebounced<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2.5">
      <span className="section-label">{label}</span>
      <div className="-mx-gutter flex gap-2 overflow-x-auto px-gutter scrollbar-none">{children}</div>
    </div>
  );
}

export default function SearchPage() {
  const [text, setText] = useState("");
  const [city, setCity] = useState("");
  const [kind, setKind] = useState<TrackKind | null>(null);
  const [style, setStyle] = useState<string | null>(null);
  const [mood, setMood] = useState<string | null>(null);
  const [bpm, setBpm] = useState<number | null>(null);
  const [musicalKey, setMusicalKey] = useState<string>(ALL_KEYS);

  const q = useDebounced(text);
  const cityQ = useDebounced(city);

  const options = useAsync(getUsedStylesAndMoods, []);
  const genres = useMemo(() => mergeOptions(GENRES, options.data?.styles ?? []), [options.data]);
  const moods = useMemo(() => mergeOptions(MOODS, options.data?.moods ?? []), [options.data]);

  const tracks = useAsync(
    () =>
      searchTracks({
        q,
        kind,
        style,
        mood,
        musicalKey: musicalKey === ALL_KEYS ? null : musicalKey,
        bpm: bpm == null ? null : BPM_RANGES[bpm].range,
      }),
    [q, kind, style, mood, musicalKey, bpm],
  );
  const people = useAsync(
    () => (cityQ ? peopleInCity(cityQ) : searchPeople(q)),
    [q, cityQ],
  );
  const queue = useMemo(() => (tracks.data ?? []).map(toPlayerTrack), [tracks.data]);

  const activeFilters = [kind, style, mood, bpm, musicalKey !== ALL_KEYS ? musicalKey : null].filter((x) => x != null).length;

  return (
    <>
      <TopBar title="Buscar" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-gutter pt-6">
        <section className="flex flex-col gap-6">
          <h1 className="font-heading text-title">
            Encontrá tu sonido
          </h1>

          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
            <Input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Temas, personas, estilos…"
              className="h-12 rounded-md border-border bg-card pl-10 text-[15px] dark:bg-card"
              aria-label="Buscar"
              enterKeyHint="search"
            />
            {text && (
              <button
                type="button"
                onClick={() => setText("")}
                aria-label="Borrar búsqueda"
                className="absolute top-1/2 right-2 flex size-8 -translate-y-1/2 items-center justify-center rounded-sm text-muted-foreground hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            )}
          </div>

          <div className="flex flex-col gap-5">
            <FilterRow label="Tipo">
              {KIND_FILTERS.map((k) => (
                <ChipButton key={k.value} active={kind === k.value} onClick={() => setKind(kind === k.value ? null : k.value)}>
                  {k.label}
                </ChipButton>
              ))}
            </FilterRow>

            <FilterRow label="Género">
              {genres.map((g) => (
                <ChipButton key={g} active={style === g} onClick={() => setStyle(style === g ? null : g)}>
                  {g}
                </ChipButton>
              ))}
            </FilterRow>

            <FilterRow label="BPM">
              {BPM_RANGES.map((r, i) => (
                <ChipButton key={r.label} mono active={bpm === i} onClick={() => setBpm(bpm === i ? null : i)}>
                  {r.label}
                </ChipButton>
              ))}
            </FilterRow>

            <FilterRow label="Mood">
              {moods.map((m) => (
                <ChipButton key={m} active={mood === m} onClick={() => setMood(mood === m ? null : m)}>
                  {m}
                </ChipButton>
              ))}
            </FilterRow>

            <div className="grid grid-cols-2 gap-3">
              <div className="flex flex-col gap-2.5">
                <span className="section-label">Tonalidad</span>
                <Select value={musicalKey} onValueChange={setMusicalKey}>
                  <SelectTrigger className="h-11 w-full rounded-md bg-card data-[size=default]:h-11 dark:bg-card" aria-label="Tonalidad">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_KEYS}>Todas</SelectItem>
                    {(options.data?.keys ?? []).map((k) => (
                      <SelectItem key={k} value={k} className="data">
                        {k}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-col gap-2.5">
                <span className="section-label">Ciudad</span>
                <div className="relative">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" strokeWidth={1.5} />
                  <Input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Ej.: Rosario"
                    className="h-11 rounded-md bg-card pl-9 dark:bg-card"
                    aria-label="Buscar personas por ciudad"
                  />
                </div>
              </div>
            </div>

            {activeFilters > 0 && (
              <button
                type="button"
                className="section-label self-start text-chip underline underline-offset-4"
                onClick={() => {
                  setKind(null);
                  setStyle(null);
                  setMood(null);
                  setBpm(null);
                  setMusicalKey(ALL_KEYS);
                }}
              >
                Limpiar filtros ({activeFilters})
              </button>
            )}
          </div>
        </section>

        {/* ---------- Personas ---------- */}
        {(q || cityQ) && (
          <section className="flex flex-col gap-4">
            <span className="section-label">{cityQ ? `Personas en "${cityQ}"` : "Personas"}</span>
            {people.loading ? (
              <TrackCardSkeleton />
            ) : people.error ? (
              <ErrorState message={people.error} onRetry={people.reload} />
            ) : people.data && people.data.length > 0 ? (
              <div className="-mx-2 flex flex-col">
                {people.data.map((u) => (
                  <Link key={u.username} href={`/u/${u.username}`} className="flex items-center gap-3 rounded-md px-2 py-2.5 transition-colors hover:bg-card">
                    <Avatar className="size-10 rounded-sm">
                      {u.avatar_url && <AvatarImage src={u.avatar_url} alt="" className="rounded-sm object-cover" />}
                      <AvatarFallback className="rounded-sm bg-elevated text-xs">
                        {(u.display_name || u.username).slice(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold">{u.display_name || u.username}</span>
                      <span className="data truncate text-xs text-muted-foreground">@{u.username}</span>
                    </div>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">No encontramos personas con esa búsqueda.</p>
            )}
          </section>
        )}

        {/* ---------- Temas ---------- */}
        <section className="flex flex-col gap-4">
          <span className="section-label">
            {tracks.data ? `${tracks.data.length} ${tracks.data.length === 1 ? "tema" : "temas"}` : "Temas"}
          </span>
          {tracks.loading ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <TrackCardSkeleton key={i} />
              ))}
            </div>
          ) : tracks.error ? (
            <ErrorState message={tracks.error} onRetry={tracks.reload} />
          ) : tracks.data && tracks.data.length > 0 ? (
            <div className="flex flex-col gap-3">
              {tracks.data.map((t, i) => (
                <TrackCard key={t.id} track={t} queue={queue} index={i} />
              ))}
            </div>
          ) : (
            <EmptyState title="No hay temas con esos filtros.">Probá sacando alguno.</EmptyState>
          )}
        </section>
      </main>
    </>
  );
}
