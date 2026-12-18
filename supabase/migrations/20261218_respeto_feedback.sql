-- MUTE · Respeto: puntos por dar feedback y empujón en Nuevos.
-- SOLO AGREGA: dos columnas nuevas, dos triggers y dos funciones de lectura.
-- No borra ni cambia datos, y comentar sigue siendo libre (sin topes ni mínimo de caracteres).
-- Se puede correr una sola vez en Supabase → SQL Editor (si se corre dos veces, no rompe nada).
--
-- Regla (decidida con Octa el 18/12/2026):
--   · Un comentario suma 1 de Respeto si es en un tema de otro y no es una respuesta.
--   · Suma uno por tema: comentar cinco veces el mismo tema cuenta una.
--   · Con 3 puntos juntados desde tu último tema, el próximo que subas sale con empujón:
--     en Nuevos aparece como si lo hubieras subido 6 horas después. Se gasta al subir.

-- 1) Qué comentarios suman.
alter table public.comments
  add column if not exists counts_as_feedback boolean not null default false;

create index if not exists comments_feedback_user_idx
  on public.comments (user_id, created_at) where counts_as_feedback;

create or replace function public.mark_feedback()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Lo decide la base: lo que mande el navegador en esta columna se ignora.
  new.counts_as_feedback := new.parent_id is null
    and exists (select 1 from tracks t where t.id = new.track_id and t.user_id <> new.user_id)
    and not exists (
      select 1 from comments c
      where c.track_id = new.track_id and c.user_id = new.user_id and c.counts_as_feedback
    );
  return new;
end $$;

drop trigger if exists comments_mark_feedback on public.comments;
create trigger comments_mark_feedback
  before insert on public.comments
  for each row execute function public.mark_feedback();

-- Los comentarios que ya existen también cuentan (el primero de cada persona en cada tema ajeno).
update public.comments c
set counts_as_feedback = true
where c.id in (
  select distinct on (c2.track_id, c2.user_id) c2.id
  from public.comments c2
  join public.tracks t on t.id = c2.track_id
  where c2.parent_id is null and t.user_id <> c2.user_id
  order by c2.track_id, c2.user_id, c2.created_at
)
and not c.counts_as_feedback;

grant select (counts_as_feedback) on public.comments to anon, authenticated;

-- 2) Orden en Nuevos (con el empujón incluido).
alter table public.tracks
  add column if not exists feed_at timestamptz;

update public.tracks set feed_at = created_at where feed_at is null;

create index if not exists tracks_feed_at_idx on public.tracks (feed_at desc);

create or replace function public.set_feed_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  last_upload timestamptz;
  earned int;
begin
  select max(created_at) into last_upload from tracks where user_id = new.user_id;
  select count(*) into earned
  from comments
  where user_id = new.user_id and counts_as_feedback
    and (last_upload is null or created_at > last_upload);

  new.feed_at := coalesce(new.created_at, now())
    + case when earned >= 3 then interval '6 hours' else interval '0' end;
  return new;
end $$;

drop trigger if exists tracks_set_feed_at on public.tracks;
create trigger tracks_set_feed_at
  before insert on public.tracks
  for each row execute function public.set_feed_at();

grant select (feed_at) on public.tracks to anon, authenticated;

-- 3) Lecturas para el perfil.
-- Total de Respeto y cuántos puntos lleva hacia el próximo empujón (0 a 3).
create or replace function public.respect_summary(p_user uuid)
returns table (total int, toward_boost int)
language sql
stable
security definer
set search_path = public
as $$
  with last_upload as (select max(created_at) as at from tracks where user_id = p_user)
  select
    (select count(*)::int from comments where user_id = p_user and counts_as_feedback),
    least(3, (select count(*)::int from comments, last_upload l
              where user_id = p_user and counts_as_feedback
                and (l.at is null or created_at > l.at)));
$$;

-- Feedbacks que suman, por día (hora de Argentina), de los últimos p_days días.
create or replace function public.feedback_activity(p_user uuid, p_days int default 28)
returns table (day date, count int)
language sql
stable
security definer
set search_path = public
as $$
  select d::date as day,
         (select count(*)::int from comments c
          where c.user_id = p_user and c.counts_as_feedback
            and (c.created_at at time zone 'America/Argentina/Buenos_Aires')::date = d::date)
  from generate_series(
    (now() at time zone 'America/Argentina/Buenos_Aires')::date - (least(greatest(p_days, 1), 365) - 1),
    (now() at time zone 'America/Argentina/Buenos_Aires')::date,
    interval '1 day'
  ) as d
  order by 1;
$$;

grant execute on function public.respect_summary(uuid) to anon, authenticated;
grant execute on function public.feedback_activity(uuid, int) to anon, authenticated;
