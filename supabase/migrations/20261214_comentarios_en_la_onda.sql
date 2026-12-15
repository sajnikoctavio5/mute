-- MUTE · Comentarios marcados en la onda.
-- SOLO AGREGA: una columna opcional en comments (el segundo del tema que comenta).
-- No borra ni cambia datos: los comentarios que ya existen quedan sin marca.
-- Se puede correr una sola vez en Supabase → SQL Editor (si se corre dos veces, no rompe nada).

alter table public.comments
  add column if not exists at_seconds numeric(7,2);

-- Entre 0 y 1 hora, y solo en comentarios principales (las respuestas no se marcan).
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'comments_at_seconds_ok') then
    alter table public.comments
      add constraint comments_at_seconds_ok
      check (at_seconds is null or (at_seconds >= 0 and at_seconds < 3600 and parent_id is null));
  end if;
end $$;
