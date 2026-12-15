-- MUTE · Playlists propias (tipo Spotify).
-- SOLO AGREGA: dos tablas nuevas (playlists y playlist_tracks), sus reglas de seguridad y dos topes.
-- No borra ni cambia datos de otras tablas.
-- Se puede correr una sola vez en Supabase → SQL Editor (si se corre dos veces, no rompe nada).
-- La tapa propia va en el bucket `covers`, en la carpeta del usuario: `{uid}/playlist-<timestamp>.jpg`
-- (las reglas de Storage que ya existen alcanzan).

-- 1) Las playlists: nombre, descripción, tapa (opcional) y si es pública o privada.
create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  description text check (description is null or char_length(description) <= 300),
  cover_path text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists playlists_user_idx on public.playlists (user_id, updated_at desc);

-- 2) Los temas de cada playlist, en orden.
create table if not exists public.playlist_tracks (
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  track_id uuid not null references public.tracks(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  primary key (playlist_id, track_id)
);
create index if not exists playlist_tracks_order_idx on public.playlist_tracks (playlist_id, position, added_at);
create index if not exists playlist_tracks_track_idx on public.playlist_tracks (track_id);

alter table public.playlists enable row level security;
alter table public.playlist_tracks enable row level security;

-- 3) Quién puede hacer qué.
--    Ver: las públicas cualquiera; las privadas solo su dueño.
--    Crear, editar y borrar: solo el dueño (los admins también pueden borrar).
drop policy if exists "playlists visibles" on public.playlists;
create policy "playlists visibles" on public.playlists for select
  using (is_public or user_id = (select auth.uid()));

drop policy if exists "crear mis playlists" on public.playlists;
create policy "crear mis playlists" on public.playlists for insert
  with check (user_id = (select auth.uid()));

drop policy if exists "editar mis playlists" on public.playlists;
create policy "editar mis playlists" on public.playlists for update
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "borrar mis playlists" on public.playlists;
create policy "borrar mis playlists" on public.playlists for delete
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "temas de playlists visibles" on public.playlist_tracks;
create policy "temas de playlists visibles" on public.playlist_tracks for select
  using (exists (
    select 1 from public.playlists p
    where p.id = playlist_id and (p.is_public or p.user_id = (select auth.uid()))
  ));

drop policy if exists "sumar a mis playlists" on public.playlist_tracks;
create policy "sumar a mis playlists" on public.playlist_tracks for insert
  with check (exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = (select auth.uid())));

drop policy if exists "ordenar mis playlists" on public.playlist_tracks;
create policy "ordenar mis playlists" on public.playlist_tracks for update
  using (exists (select 1 from public.playlists p where p.id = playlist_id and p.user_id = (select auth.uid())));

drop policy if exists "sacar de mis playlists" on public.playlist_tracks;
create policy "sacar de mis playlists" on public.playlist_tracks for delete
  using (exists (
    select 1 from public.playlists p
    where p.id = playlist_id and (p.user_id = (select auth.uid()) or (select public.is_admin()))
  ));

-- Permisos por columna: el dueño no puede cambiar de quién es la playlist ni su fecha de creación.
revoke all on public.playlists from anon, authenticated;
grant select on public.playlists to anon, authenticated;
grant insert (name, description, cover_path, is_public, user_id) on public.playlists to authenticated;
grant update (name, description, cover_path, is_public, updated_at) on public.playlists to authenticated;
grant delete on public.playlists to authenticated;

revoke all on public.playlist_tracks from anon, authenticated;
grant select on public.playlist_tracks to anon, authenticated;
grant insert (playlist_id, track_id, position) on public.playlist_tracks to authenticated;
grant update (position) on public.playlist_tracks to authenticated;
grant delete on public.playlist_tracks to authenticated;

-- 4) Topes anti-abuso: hasta 50 playlists por persona y 300 temas por playlist.
--    Cada vez que se suma un tema, la playlist sube arriba en "Tus playlists".
create or replace function public.playlists_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'playlists' then
    if (select count(*) from public.playlists where user_id = new.user_id) >= 50 then
      raise exception 'playlist_limit: llegaste al máximo de 50 playlists';
    end if;
  else
    if (select count(*) from public.playlist_tracks where playlist_id = new.playlist_id) >= 300 then
      raise exception 'playlist_limit: esta playlist ya tiene 300 temas';
    end if;
    update public.playlists set updated_at = now() where id = new.playlist_id;
  end if;
  return new;
end $$;

drop trigger if exists playlists_guard on public.playlists;
create trigger playlists_guard before insert on public.playlists
  for each row execute function public.playlists_guard();

drop trigger if exists playlist_tracks_guard on public.playlist_tracks;
create trigger playlist_tracks_guard before insert on public.playlist_tracks
  for each row execute function public.playlists_guard();

revoke execute on function public.playlists_guard() from anon, authenticated, public;
