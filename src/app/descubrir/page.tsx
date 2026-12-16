"use client";

import { Suspense, useMemo, useRef, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Bookmark, ChevronLeft, ChevronRight, LayoutList, ListMusic, Search, TrendingUp } from "lucide-react";

import { useAccountGate } from "@/components/auth/account-gate";
import { TopBar } from "@/components/layout/top-bar";
import { PlayButton } from "@/components/player/play-button";
import { toPlayerTrack, usePlayer, type PlayerTrack } from "@/components/player/player-provider";
import { Cover } from "@/components/tracks/cover";
import { Equalizer } from "@/components/tracks/equalizer";
import { EmptyState, ErrorState } from "@/components/tracks/states";
import { TrackCard } from "@/components/tracks/track-card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { getDiscover, getGenre, type GenreTile, type NewProducer } from "@/lib/discover";
import { formatNumber } from "@/lib/format";
import { publicUrl } from "@/lib/supabase";
import type { Track } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

export default function DiscoverPage() {
  return (
    <Suspense fallback={<DiscoverFrame />}>
      <DiscoverRouter />
    </Suspense>
  );
}

function DiscoverRouter() {
  const genre = useSearchParams().get("genero");
  return genre ? <GenreView genre={genre} /> : <DiscoverHome />;
}

/* ---------- Pantalla principal ---------- */

function DiscoverFrame({ children }: { children?: ReactNode }) {
  return (
    <>
      <TopBar title="Descubrir" />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-9 px-gutter pt-4 pb-10 lg:max-w-wide lg:px-8">
        <SearchEntry />
        {children ?? <RowsSkeleton />}
      </main>
    </>
  );
}

/** Como la lupa de Instagram: arriba el buscador, abajo lo que te puede gustar. */
function SearchEntry() {
  return (
    <Link
      href="/buscar"
      // En compu el buscador ya está en la barra de arriba.
      className="flex h-12 items-center gap-3 rounded-md border border-border bg-card px-3.5 text-[15px] text-muted-foreground transition-colors hover:border-wave lg:hidden"
    >
      <Search className="size-4" strokeWidth={1.5} aria-hidden />
      Temas, personas, estilos…
    </Link>
  );
}

function DiscoverHome() {
  const { session, me } = useAccountGate();
  const uid = session?.user.id ?? null;
  const styles = me?.styles ?? null;
  const d = useAsync(() => getDiscover({ uid, myStyles: styles }), [uid, (styles ?? []).join("|")]);

  if (d.error && !d.data) {
    return (
      <DiscoverFrame>
        <ErrorState message={d.error} onRetry={d.reload} />
      </DiscoverFrame>
    );
  }
  if (!d.data) return <DiscoverFrame />;
  const data = d.data;
  const empty = !data.fresh.length;

  return (
    <DiscoverFrame>
      {empty ? (
        <EmptyState title="Todavía no hay temas para descubrir" action={<Link href="/subir" className="section-label text-chip underline underline-offset-4">Subí el primero</Link>}>
          Cuando la gente suba sus beats, acá vas a ver lo que pega y lo nuevo.
        </EmptyState>
      ) : (
        <>
          <QuickGrid recent={data.recent} />

          <TrackRow
            id="para-vos"
            label={data.personal ? "hecho para vos" : "para arrancar"}
            title="Para vos"
            lead={
              data.personal && data.tasteLabels.length
                ? `Por lo que escuchás: ${data.tasteLabels.join(", ")}`
                : "Lo que más se mueve ahora. Escuchá un par y esta fila se arma a tu gusto."
            }
            tracks={data.forYou}
          />

          <TrackRow
            id="subiendo"
            label="esta semana"
            title="Subiendo"
            lead="Likes, comentarios y escuchas de los últimos 7 días."
            tracks={data.rising}
            numbered
          />

          {data.because && (
            <TrackRow
              label={`porque escuchaste ${data.because.seed.title}`}
              title="Del mismo palo"
              lead="Mismo estilo o BPM parecido."
              tracks={data.because.tracks}
            />
          )}

          <ProducerRow producers={data.producers} />

          <TrackRow id="lo-nuevo" label="recién subidos" title="Lo nuevo" tracks={data.fresh} />

          {data.recent.length > 2 && <TrackRow label="en este dispositivo" title="Volvé a escuchar" tracks={data.recent} />}

          <GenreGrid genres={data.genres} />

          <ExploreMosaic tracks={data.explore} />
        </>
      )}
    </DiscoverFrame>
  );
}

/* ---------- Accesos rápidos (grilla de arriba, como Spotify) ---------- */

function QuickGrid({ recent }: { recent: Track[] }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const queue = useMemo(() => recent.map(toPlayerTrack), [recent]);
  const shortcuts: { label: string; href: string; icon: typeof Bookmark }[] = [
    { label: "Subiendo", href: "#subiendo", icon: TrendingUp },
    { label: "Playlists", href: "/playlists", icon: ListMusic },
    { label: "Guardados", href: "/guardados", icon: Bookmark },
    { label: "Tablón", href: "/tablon", icon: LayoutList },
  ];
  // Hasta 4 temas escuchados hace poco, siempre en número par para que la grilla quede pareja.
  const n = Math.min(queue.length, 4);
  const recentTiles = queue.slice(0, n - (n % 2));
  const tile = "group flex h-14 items-center gap-3 overflow-hidden rounded-sm bg-card pr-3 text-left transition-colors hover:bg-elevated";

  return (
    <nav
      aria-label="Accesos rápidos"
      className={cn("grid grid-cols-2 gap-2", (recentTiles.length + shortcuts.length) % 4 === 0 ? "lg:grid-cols-4" : "lg:grid-cols-3")}
    >
      {recentTiles.map((pt) => {
        const playing = current?.id === pt.id && isPlaying;
        return (
          <button key={pt.id} type="button" className={tile} onClick={() => playOrToggle(pt, queue)} aria-label={playing ? `Pausar ${pt.title}` : `Reproducir ${pt.title}`}>
            <Cover src={pt.coverUrl} alt="" className="size-14 rounded-none border-0" iconSize="size-5" />
            <span className="flex min-w-0 flex-1 items-center gap-2">
              {current?.id === pt.id && <Equalizer playing={isPlaying} />}
              <span className="truncate text-[13px] font-semibold">{pt.title}</span>
            </span>
          </button>
        );
      })}
      {shortcuts.map(({ label, href, icon: Icon }) => (
        <Link key={label} href={href} className={tile}>
          <span className="flex size-14 shrink-0 items-center justify-center bg-elevated text-chip">
            <Icon className="size-5" strokeWidth={1.5} aria-hidden />
          </span>
          <span className="truncate text-[13px] font-semibold">{label}</span>
        </Link>
      ))}
    </nav>
  );
}

/* ---------- Filas deslizables ---------- */

function RowShell({
  id,
  label,
  title,
  lead,
  action,
  children,
}: {
  id?: string;
  label?: string;
  title: string;
  lead?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const nudge = (dir: 1 | -1) => scroller.current?.scrollBy({ left: dir * scroller.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <section id={id} className="flex scroll-mt-20 flex-col gap-3" aria-label={title}>
      <header className="flex items-end justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-0.5">
          {label && <span className="section-label truncate">{label}</span>}
          <h2 className="font-heading text-xl leading-tight">{title}</h2>
          {lead && <p className="truncate text-[13px] text-muted-foreground">{lead}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {action}
          {/* Flechas solo en compu: en el celu se desliza con el dedo. */}
          <button type="button" onClick={() => nudge(-1)} aria-label="Anterior" className="hidden size-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-card hover:text-foreground lg:flex">
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" onClick={() => nudge(1)} aria-label="Siguiente" className="hidden size-8 items-center justify-center rounded-sm text-muted-foreground hover:bg-card hover:text-foreground lg:flex">
            <ChevronRight className="size-4" />
          </button>
        </div>
      </header>
      <div
        ref={scroller}
        className="-mx-gutter flex snap-x snap-mandatory scroll-px-gutter gap-3 overflow-x-auto px-gutter pb-1 scrollbar-none lg:-mx-8 lg:scroll-px-8 lg:px-8"
      >
        {children}
      </div>
    </section>
  );
}

function TrackRow({
  id,
  label,
  title,
  lead,
  tracks,
  numbered,
}: {
  id?: string;
  label?: string;
  title: string;
  lead?: string;
  tracks: Track[];
  numbered?: boolean;
}) {
  const queue = useMemo(() => tracks.map(toPlayerTrack), [tracks]);
  if (!tracks.length) return null;
  return (
    <RowShell id={id} label={label} title={title} lead={lead}>
      {tracks.map((t, i) => (
        <TrackTile key={t.id} track={t} pt={queue[i]} queue={queue} rank={numbered ? i + 1 : undefined} />
      ))}
    </RowShell>
  );
}

/** Tema en una fila: portada grande (tocás y suena), título que lleva al tema, @usuario y datos en mono. */
function TrackTile({ track, pt, queue, rank }: { track: Track; pt: PlayerTrack; queue: PlayerTrack[]; rank?: number }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const isCurrent = current?.id === track.id;
  const playing = isCurrent && isPlaying;
  const meta = [track.bpm ? `${track.bpm} bpm` : null, track.style].filter(Boolean).join(" · ");

  return (
    <article className="flex w-[9.5rem] shrink-0 snap-start flex-col gap-2 sm:w-40 lg:w-44">
      <div className="group relative">
        <button type="button" className="block w-full" onClick={() => playOrToggle(pt, queue)} aria-label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}>
          <Cover src={pt.coverUrl} alt="" className={cn("w-full rounded-sm transition-[border-color]", isCurrent && "border-wave")} iconSize="size-9" />
        </button>
        {rank != null && (
          <span className={cn("data absolute top-1.5 left-1.5 rounded-xs bg-background/85 px-1.5 py-0.5 text-[11px]", rank === 1 ? "text-primary" : "text-chip")}>
            {String(rank).padStart(2, "0")}
          </span>
        )}
        <PlayButton
          size="sm"
          playing={playing}
          label={playing ? `Pausar ${track.title}` : `Reproducir ${track.title}`}
          onClick={() => playOrToggle(pt, queue)}
          className={cn(
            "absolute right-2 bottom-2 transition-[opacity,transform] duration-150",
            // En el celu siempre a mano; en compu aparece al pasar el mouse (o si está sonando).
            playing ? "opacity-100" : "opacity-100 lg:translate-y-1 lg:opacity-0 lg:group-hover:translate-y-0 lg:group-hover:opacity-100 lg:focus-visible:opacity-100",
          )}
        />
      </div>
      <div className="flex min-w-0 flex-col">
        <Link href={`/tema/${track.id}`} className="flex items-center gap-1.5 text-[14px] leading-snug font-semibold hover:underline">
          {isCurrent && <Equalizer playing={isPlaying} />}
          <span className="truncate">{track.title}</span>
        </Link>
        <Link href={`/u/${pt.username}`} className="truncate text-[13px] text-muted-foreground hover:text-chip">
          @{pt.username}
        </Link>
        {meta && <span className="data mt-0.5 truncate text-[11px] text-muted-foreground">{meta}</span>}
      </div>
    </article>
  );
}

/* ---------- Productores nuevos ---------- */

function ProducerRow({ producers }: { producers: NewProducer[] }) {
  if (!producers.length) return null;
  return (
    <RowShell label="recién llegados" title="Productores nuevos" lead="Gente que se sumó hace poco y ya subió algo.">
      {producers.map((p) => {
        const name = p.display_name || p.username;
        return (
          <Link key={p.id} href={`/u/${p.username}`} className="group flex w-28 shrink-0 snap-start flex-col items-center gap-2 text-center">
            <Avatar className="size-24 border border-border transition-colors group-hover:border-wave">
              {p.avatar_url && <AvatarImage src={p.avatar_url} alt="" className="object-cover" />}
              <AvatarFallback className="bg-elevated font-heading text-2xl text-chip">{name.slice(0, 1).toUpperCase()}</AvatarFallback>
            </Avatar>
            <span className="flex w-full flex-col">
              <span className="truncate text-[13px] font-semibold">{name}</span>
              <span className="data text-[11px] text-muted-foreground">
                {formatNumber(p.tracks)} {p.tracks === 1 ? "tema" : "temas"}
              </span>
            </span>
          </Link>
        );
      })}
    </RowShell>
  );
}

/* ---------- Géneros ---------- */

function GenreGrid({ genres }: { genres: GenreTile[] }) {
  if (!genres.length) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Explorar por género">
      <header className="flex flex-col gap-0.5">
        <span className="section-label">explorar por género</span>
        <h2 className="font-heading text-xl leading-tight">Géneros</h2>
      </header>
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {genres.map((g) => {
          const cover = publicUrl("covers", g.cover);
          return (
            <li key={g.name}>
              <Link
                href={`/descubrir?genero=${encodeURIComponent(g.name)}`}
                className="group relative flex h-20 items-start justify-between overflow-hidden rounded-sm border border-border bg-card p-3 transition-colors hover:border-wave"
              >
                <span className="flex flex-col">
                  <span className="font-heading text-[15px] leading-tight">{g.name}</span>
                  <span className="data text-[11px] text-muted-foreground">{formatNumber(g.count)}</span>
                </span>
                {/* Portada del tema más escuchado del género, inclinada en la esquina como un disco asomando. */}
                <span className="absolute -right-3 -bottom-3 size-16 rotate-[18deg] overflow-hidden rounded-xs border border-border bg-elevated transition-transform duration-200 group-hover:rotate-[10deg]">
                  {cover && (
                    // eslint-disable-next-line @next/next/no-img-element -- portadas de Supabase Storage
                    <img src={cover} alt="" className="size-full object-cover" loading="lazy" decoding="async" />
                  )}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* ---------- Mosaico tipo lupa de Instagram ---------- */

function ExploreMosaic({ tracks }: { tracks: Track[] }) {
  const { current, isPlaying, playOrToggle } = usePlayer();
  const queue = useMemo(() => tracks.map(toPlayerTrack), [tracks]);
  if (tracks.length < 6) return null;
  return (
    <section className="flex flex-col gap-3" aria-label="Más para explorar">
      <header className="flex flex-col gap-0.5">
        <span className="section-label">se mezcla todos los días</span>
        <h2 className="font-heading text-xl leading-tight">Más para explorar</h2>
      </header>
      <ul className="-mx-gutter grid grid-flow-dense grid-cols-3 gap-0.5 lg:mx-0 lg:grid-cols-5 lg:gap-1">
        {tracks.map((t, i) => {
          const pt = queue[i];
          const isCurrent = current?.id === t.id;
          // Cada 9 cuadros, uno grande (2×2), alternando de lado: el ritmo de la lupa de Instagram.
          const big = i % 9 === 2 || i % 9 === 6;
          const right = i % 9 === 6;
          return (
            <li
              key={t.id}
              className={cn("group relative", big ? "col-span-2 row-span-2" : "aspect-square", right && "col-start-2 lg:col-start-auto")}
            >
              {/* El cuadro grande toma el alto de las dos filas que ocupa: la portada lo llena entero. */}
              <Link href={`/tema/${t.id}`} className="absolute inset-0" aria-label={`${t.title}, de @${pt.username}`}>
                <Cover src={pt.coverUrl} alt="" className="aspect-auto size-full rounded-none border-0" iconSize={big ? "size-10" : "size-6"} />
                {!pt.coverUrl && (
                  <span className="absolute inset-x-2 bottom-2 truncate text-left text-[12px] font-semibold text-chip">{t.title}</span>
                )}
              </Link>
              <button
                type="button"
                onClick={() => playOrToggle(pt, queue)}
                aria-label={isCurrent && isPlaying ? `Pausar ${t.title}` : `Reproducir ${t.title}`}
                className="absolute top-1.5 right-1.5 flex size-7 items-center justify-center rounded-full bg-background/80 text-foreground"
              >
                {isCurrent ? <Equalizer playing={isPlaying} /> : <PlayGlyph />}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function PlayGlyph() {
  return (
    <svg viewBox="0 0 10 10" className="ml-px size-2.5 fill-current" aria-hidden>
      <path d="M2 1 L9 5 L2 9 Z" />
    </svg>
  );
}

/* ---------- Vista de un género ---------- */

function GenreView({ genre }: { genre: string }) {
  const router = useRouter();
  const g = useAsync(() => getGenre(genre), [genre]);
  const queue = useMemo(() => (g.data?.top ?? []).map(toPlayerTrack), [g.data]);

  return (
    <>
      <TopBar title={genre} />
      <main className="mx-auto flex w-full max-w-3xl flex-col gap-9 px-gutter pt-4 pb-10 lg:max-w-wide lg:px-8">
        <div className="flex flex-col gap-3">
          <button type="button" onClick={() => router.push("/descubrir")} className="section-label flex items-center gap-1.5 self-start hover:text-chip">
            <ArrowLeft className="size-3.5" /> Descubrir
          </button>
          <h1 className="font-heading text-title">{genre}</h1>
        </div>
        {g.error && <ErrorState message={g.error} onRetry={g.reload} />}
        {!g.data && !g.error && <RowsSkeleton />}
        {g.data && !g.data.top.length && (
          <EmptyState title={`Todavía no hay temas de ${genre}`} action={<Link href="/subir" className="section-label text-chip underline underline-offset-4">Subí el primero</Link>} />
        )}
        {g.data && g.data.top.length > 0 && (
          <>
            <TrackRow label="recién subidos" title={`Lo nuevo en ${genre}`} tracks={g.data.fresh} />
            <section className="flex flex-col gap-3" aria-label="Lo más escuchado">
              <header className="flex flex-col gap-0.5">
                <span className="section-label">de siempre</span>
                <h2 className="font-heading text-xl leading-tight">Lo más escuchado</h2>
              </header>
              <div className="flex flex-col">
                {g.data.top.map((t, i) => (
                  <TrackCard key={t.id} track={t} queue={queue} index={i} />
                ))}
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}

/* ---------- Esqueleto ---------- */

function RowsSkeleton() {
  return (
    <div className="flex flex-col gap-9" aria-busy aria-label="Cargando">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-14 rounded-sm bg-card" />
        ))}
      </div>
      {[0, 1].map((r) => (
        <div key={r} className="flex flex-col gap-3">
          <Skeleton className="h-5 w-32 bg-card" />
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 5 }, (_, i) => (
              <div key={i} className="flex w-[9.5rem] shrink-0 flex-col gap-2">
                <Skeleton className="aspect-square w-full rounded-sm bg-card" />
                <Skeleton className="h-3.5 w-3/4 bg-card" />
                <Skeleton className="h-3 w-1/2 bg-card" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
