-- MUTE · Temas privados: un tema que solo escucha su dueño (no sale en el feed, ni en búsquedas, ni en el perfil para otros).
-- Agrega una columna (todos los temas que ya existen quedan públicos) y cambia quién puede VER un tema.
-- No borra ni cambia datos. Se puede correr una sola vez en Supabase → SQL Editor (si se corre dos veces, no rompe nada).
-- Ojo: el mp3 sigue en el bucket público `audio`. Nadie lo encuentra en la app, pero alguien con el link exacto al archivo podría abrirlo.

alter table public.tracks
  add column if not exists is_private boolean not null default false;

-- El dueño puede elegirlo al subir y cambiarlo después
grant insert (is_private) on public.tracks to authenticated;
grant update (is_private) on public.tracks to authenticated;

-- Ver un tema: los públicos cualquiera; los privados solo su dueño (y los admins, para moderar)
drop policy if exists "temas visibles" on public.tracks;
create policy "temas visibles" on public.tracks for select
  using (not is_private or user_id = (select auth.uid()) or (select public.is_admin()));
