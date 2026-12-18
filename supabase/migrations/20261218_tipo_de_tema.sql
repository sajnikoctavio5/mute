-- MUTE · Tipo de tema: beat, canción terminada o sample.
-- Agrega UNA columna a `tracks`. Todos los temas que ya existen quedan como "beat" (el valor por defecto).
-- No borra ni cambia otros datos. Se puede correr en Supabase → SQL Editor; si se corre dos veces no rompe nada.

alter table public.tracks
  add column if not exists kind text not null default 'beat';

-- Solo estos tres valores
alter table public.tracks drop constraint if exists tracks_kind_check;
alter table public.tracks
  add constraint tracks_kind_check check (kind in ('beat', 'cancion', 'sample'));

-- Que se pueda leer (la tabla tiene permisos por columna)
grant select (kind) on public.tracks to anon, authenticated;

-- El dueño lo elige al subir y lo puede cambiar después (como estilo y mood)
grant insert (kind) on public.tracks to authenticated;
grant update (kind) on public.tracks to authenticated;

-- Para filtrar rápido en el buscador
create index if not exists tracks_kind_idx on public.tracks (kind);
