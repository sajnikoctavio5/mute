-- MUTE · Estadísticas: contar también lo que hace el dueño en sus temas.
-- Antes no se contaban tus propios likes, comentarios, calificaciones y escuchas, y por eso
-- había temas con likes que en Estadísticas daban 0. Ahora coincide con los contadores de cada tema.
-- SOLO reemplaza las dos funciones de lectura: no toca tablas ni datos. Se puede correr más de una vez.

-- 1) Serie por día (hora de Argentina) de TUS temas: escuchas, likes, comentarios y calificaciones.
--    p_track vacío = todos tus temas. Cuenta a todos, también al dueño (igual que los contadores de cada tema).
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
    where e.created_at >= b.t0 and e.created_at < b.t1
    group by 1
  ),
  l as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.likes x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1
    group by 1
  ),
  c as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.comments x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1
    group by 1
  ),
  r as (
    select (x.created_at at time zone 'America/Argentina/Buenos_Aires')::date as d, count(*) as n
    from public.ratings x join mine m on m.id = x.track_id, bounds b
    where x.created_at >= b.t0 and x.created_at < b.t1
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

-- 2) Lo mismo pero sumado por tema, para la tabla "Tus temas" del período.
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
      where e.track_id = t.id and e.created_at >= b.t0 and e.created_at < b.t1)::int,
    (select count(*) from public.likes x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1)::int,
    (select count(*) from public.comments x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1)::int,
    (select count(*) from public.ratings x, b
      where x.track_id = t.id and x.created_at >= b.t0 and x.created_at < b.t1)::int
  from public.tracks t
  where t.user_id = auth.uid() and p_to >= p_from and p_to - p_from <= 400;
$$;

revoke execute on function public.my_stats_daily(date, date, uuid) from public, anon;
revoke execute on function public.my_stats_by_track(date, date) from public, anon;
grant execute on function public.my_stats_daily(date, date, uuid) to authenticated;
grant execute on function public.my_stats_by_track(date, date) to authenticated;
