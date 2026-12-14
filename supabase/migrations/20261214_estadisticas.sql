-- MUTE · Estadísticas de tus temas.
-- SOLO AGREGA: una tabla nueva (play_events), un trigger y dos funciones de lectura.
-- No borra ni cambia datos. No toca increment_play: el trigger escucha cuando sube tracks.plays.
-- Se puede correr una sola vez en Supabase → SQL Editor (si se corre dos veces, no rompe nada).

-- 1) Cada escucha con su fecha. Nadie la lee ni escribe directo desde la web:
--    se llena sola (trigger) y se consulta solo con las funciones de abajo.
create table if not exists public.play_events (
  id bigint generated always as identity primary key,
  track_id uuid not null references public.tracks(id) on delete cascade,
  listener_id uuid references auth.users(id) on delete set null, -- vacío si escuchó sin cuenta
  created_at timestamptz not null default now()
);

create index if not exists play_events_track_created_idx on public.play_events (track_id, created_at);

alter table public.play_events enable row level security;
revoke all on public.play_events from anon, authenticated;
-- (sin políticas a propósito: el navegador no puede leer quién escuchó qué)

-- 2) Cuando increment_play suma un play, se guarda la escucha con fecha.
create or replace function public.log_play_event()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.play_events (track_id, listener_id) values (new.id, auth.uid());
  return new;
end;
$$;

revoke execute on function public.log_play_event() from public, anon, authenticated;

create or replace trigger tracks_log_play
  after update of plays on public.tracks
  for each row
  when (new.plays > old.plays)
  execute function public.log_play_event();

-- 3) Serie por día (hora de Argentina) de TUS temas: escuchas, likes, comentarios y calificaciones.
--    p_track vacío = todos tus temas. No cuenta lo que hiciste vos mismo en tus temas.
create or replace function public.my_stats_daily(p_from date, p_to date, p_track uuid default null)
returns table (day date, plays int, likes int, comments int, ratings int)
language sql
stable
security definer
set search_path = public
as $$
  with mine as (
    select id from public.tracks
    where user_id = auth.uid() and (p_track is null or id = p_track)
  ),
  bounds as (
    select (p_from::timestamp at time zone 'America/Argentina/Buenos_Aires') as t0,
           ((p_to + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires') as t1
  ),
  days as (
    select generate_series(p_from, p_to, interval '1 day')::date as day
    where auth.uid() is not null and p_to >= p_from and p_to - p_from <= 400
  ),
  p as (
    select (e.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.play_events e join mine m on m.id = e.track_id, bounds b
    where e.created_at >= b.t0 and e.created_at < b.t1 and e.listener_id is distinct from auth.uid()
    group by 1
  ),
  l as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.likes x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid()
    group by 1
  ),
  c as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.comments x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid()
    group by 1
  ),
  r as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.ratings x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid()
    group by 1
  )
  select days.day,
         coalesce(p.n, 0)::int, coalesce(l.n, 0)::int, coalesce(c.n, 0)::int, coalesce(r.n, 0)::int
  from days
  left join p on p.d = days.day
  left join l on l.d = days.day
  left join c on c.d = days.day
  left join r on r.d = days.day
  order by days.day;
$$;

-- 4) Lo mismo pero sumado por tema, para la tabla "Tus temas" del período.
create or replace function public.my_stats_by_track(p_from date, p_to date)
returns table (track_id uuid, plays int, likes int, comments int, ratings int)
language sql
stable
security definer
set search_path = public
as $$
  with b as (
    select (p_from::timestamp at time zone 'America/Argentina/Buenos_Aires') as t0,
           ((p_to + 1)::timestamp at time zone 'America/Argentina/Buenos_Aires') as t1
  )
  select t.id,
    (select count(*) from public.play_events e, b
      where e.track_id = t.id and e.created_at >= b.t0 and e.created_at < b.t1
        and e.listener_id is distinct from auth.uid())::int,
    (select count(*) from public.likes x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid())::int,
    (select count(*) from public.comments x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid())::int,
    (select count(*) from public.ratings x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1 and x.user_id <> auth.uid())::int
  from public.tracks t
  where t.user_id = auth.uid() and p_to >= p_from and p_to - p_from <= 400;
$$;

revoke execute on function public.my_stats_daily(date, date, uuid) from public, anon;
revoke execute on function public.my_stats_by_track(date, date) from public, anon;
grant execute on function public.my_stats_daily(date, date, uuid) to authenticated;
grant execute on function public.my_stats_by_track(date, date) to authenticated;
