-- MUTE · Historias musicales de 24 horas y destacadas del perfil.
-- SOLO AGREGA: cuatro tablas nuevas con sus reglas de seguridad. No borra ni cambia datos de otras tablas.
-- Lo único que toca de lo que ya existe es la lista de cosas que se pueden denunciar (suma "story").
-- Se corre entero en Supabase → SQL Editor. Si se corre dos veces, no rompe nada.
--
-- Cómo funciona:
--   · Una historia es un fragmento de audio de 3 a 30 segundos: de un tema público de MUTE (track_id + desde qué
--     segundo) o de un mp3 nuevo (audio_path: solo se sube el pedacito, nunca el tema entero).
--   · A las 24 horas deja de verla todo el mundo menos quien la subió (le queda en su archivo privado).
--     No hace falta ninguna tarea programada: lo resuelve la regla de quién puede ver cada historia.
--   · Si el dueño la suma a una destacada, queda visible en su perfil para siempre.

/* ---------- 1) Historias ---------- */

create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  track_id uuid references public.tracks(id) on delete cascade,
  audio_path text,
  cover_path text,
  title text check (title is null or char_length(btrim(title)) between 1 and 80),
  caption text check (caption is null or char_length(btrim(caption)) between 1 and 150),
  start_s numeric(7,2) not null default 0 check (start_s >= 0),
  duration_s numeric(4,2) not null check (duration_s between 3 and 30),
  -- Dibujo de la onda del fragmento: hasta 64 barras de 0 a 100.
  peaks smallint[] check (peaks is null or cardinality(peaks) <= 64),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '24 hours',
  -- O es de un tema de MUTE, o es un fragmento nuevo con título.
  constraint stories_source check (
    (track_id is not null and audio_path is null) or (track_id is null and audio_path is not null and title is not null)
  ),
  constraint stories_owner_unique unique (user_id, id)
);
create index if not exists stories_expires_idx on public.stories (expires_at desc);
create index if not exists stories_user_idx on public.stories (user_id, created_at desc);
create index if not exists stories_track_idx on public.stories (track_id);

/* ---------- 2) Destacadas ---------- */

create table if not exists public.story_highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 20),
  created_at timestamptz not null default now(),
  constraint story_highlights_owner_unique unique (user_id, id)
);

-- Qué historias tiene cada destacada. Las dos claves llevan user_id: la base no deja mezclar cosas de otra persona.
create table if not exists public.story_highlight_items (
  user_id uuid not null,
  highlight_id uuid not null,
  story_id uuid not null,
  added_at timestamptz not null default now(),
  primary key (highlight_id, story_id),
  constraint story_highlight_items_highlight_fkey foreign key (user_id, highlight_id)
    references public.story_highlights (user_id, id) on delete cascade,
  constraint story_highlight_items_story_fkey foreign key (user_id, story_id)
    references public.stories (user_id, id) on delete cascade
);
create index if not exists story_highlight_items_story_idx on public.story_highlight_items (user_id, story_id);

/* ---------- 3) Vistas: para apagar el círculo y para "Visto por" ---------- */

create table if not exists public.story_views (
  story_id uuid not null references public.stories(id) on delete cascade,
  viewer_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (story_id, viewer_id)
);
create index if not exists story_views_viewer_idx on public.story_views (viewer_id);

/* ---------- 4) Quién puede hacer qué ---------- */

alter table public.stories enable row level security;
alter table public.story_highlights enable row level security;
alter table public.story_highlight_items enable row level security;
alter table public.story_views enable row level security;

-- Ver sin cuenta: las vigentes y las destacadas (y si es de un tema, que el tema siga público).
drop policy if exists "historias visibles sin cuenta" on public.stories;
create policy "historias visibles sin cuenta" on public.stories for select to anon
  using (
    (expires_at > now() or exists (select 1 from public.story_highlight_items i where i.story_id = stories.id))
    and (track_id is null or exists (select 1 from public.tracks t where t.id = stories.track_id))
  );

-- Ver con cuenta: lo mismo, más las propias siempre; y nada entre personas bloqueadas.
drop policy if exists "historias visibles" on public.stories;
create policy "historias visibles" on public.stories for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select public.is_admin())
    or (
      (expires_at > now() or exists (select 1 from public.story_highlight_items i where i.story_id = stories.id))
      and (track_id is null or exists (select 1 from public.tracks t where t.id = stories.track_id))
      and not public.is_blocked_by(user_id)
      and not exists (select 1 from public.blocks b where b.blocker_id = (select auth.uid()) and b.blocked_id = stories.user_id)
    )
  );

drop policy if exists "subir mis historias" on public.stories;
create policy "subir mis historias" on public.stories for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "borrar mis historias" on public.stories;
create policy "borrar mis historias" on public.stories for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "destacadas visibles" on public.story_highlights;
create policy "destacadas visibles" on public.story_highlights for select using (true);
drop policy if exists "crear mis destacadas" on public.story_highlights;
create policy "crear mis destacadas" on public.story_highlights for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "editar mis destacadas" on public.story_highlights;
create policy "editar mis destacadas" on public.story_highlights for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "borrar mis destacadas" on public.story_highlights;
create policy "borrar mis destacadas" on public.story_highlights for delete to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

drop policy if exists "historias de destacadas visibles" on public.story_highlight_items;
create policy "historias de destacadas visibles" on public.story_highlight_items for select using (true);
drop policy if exists "sumar a mis destacadas" on public.story_highlight_items;
create policy "sumar a mis destacadas" on public.story_highlight_items for insert to authenticated
  with check (user_id = (select auth.uid()));
drop policy if exists "sacar de mis destacadas" on public.story_highlight_items;
create policy "sacar de mis destacadas" on public.story_highlight_items for delete to authenticated
  using (user_id = (select auth.uid()));

-- Las vistas las ven quien miró y quien subió la historia. Nadie más.
drop policy if exists "vistas de historias" on public.story_views;
create policy "vistas de historias" on public.story_views for select to authenticated
  using (
    viewer_id = (select auth.uid())
    or exists (select 1 from public.stories s where s.id = story_id and s.user_id = (select auth.uid()))
  );
drop policy if exists "marcar historia vista" on public.story_views;
create policy "marcar historia vista" on public.story_views for insert to authenticated
  with check (
    viewer_id = (select auth.uid())
    and exists (select 1 from public.stories s where s.id = story_id)
  );

-- Permisos por columna: las fechas las pone la base, y una historia publicada no se edita.
revoke all on public.stories, public.story_highlights, public.story_highlight_items, public.story_views from anon, authenticated;
grant select on public.stories, public.story_highlights, public.story_highlight_items to anon, authenticated;
grant insert (user_id, track_id, audio_path, cover_path, title, caption, start_s, duration_s, peaks) on public.stories to authenticated;
grant delete on public.stories to authenticated;
grant insert (user_id, name), update (name), delete on public.story_highlights to authenticated;
grant insert (user_id, highlight_id, story_id), delete on public.story_highlight_items to authenticated;
grant select, insert (story_id, viewer_id) on public.story_views to authenticated;

/* ---------- 5) Controles al publicar y topes anti-abuso ---------- */

create or replace function public.stories_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'stories' then
    new.created_at := now();
    new.expires_at := now() + interval '24 hours';
    if (select count(*) from public.stories where user_id = new.user_id and created_at > now() - interval '1 hour') >= 15 then
      raise exception 'rate_limit: Vas muy rápido, esperá un ratito.';
    end if;
    if new.track_id is not null and not exists (select 1 from public.tracks where id = new.track_id and not is_private) then
      raise exception 'story_invalida: Ese tema es privado o ya no existe.';
    end if;
    -- Los archivos tienen que estar en la carpeta de quien publica.
    if (new.audio_path is not null and new.audio_path not like new.user_id::text || '/%')
       or (new.cover_path is not null and new.cover_path not like new.user_id::text || '/%') then
      raise exception 'story_invalida: El archivo no es tuyo.';
    end if;
  elsif tg_table_name = 'story_highlights' then
    if (select count(*) from public.story_highlights where user_id = new.user_id) >= 30 then
      raise exception 'story_invalida: Llegaste al máximo de 30 destacadas.';
    end if;
  else
    if (select count(*) from public.story_highlight_items where highlight_id = new.highlight_id) >= 100 then
      raise exception 'story_invalida: Esta destacada ya tiene 100 historias.';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.stories_guard() from public, anon, authenticated;

drop trigger if exists stories_guard on public.stories;
create trigger stories_guard before insert on public.stories
  for each row execute function public.stories_guard();
drop trigger if exists story_highlights_guard on public.story_highlights;
create trigger story_highlights_guard before insert on public.story_highlights
  for each row execute function public.stories_guard();
drop trigger if exists story_highlight_items_guard on public.story_highlight_items;
create trigger story_highlight_items_guard before insert on public.story_highlight_items
  for each row execute function public.stories_guard();

-- Una destacada que se queda sin historias se borra sola (como en Instagram).
create or replace function public.story_highlights_cleanup()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.story_highlights h
  where h.id = old.highlight_id
    and not exists (select 1 from public.story_highlight_items i where i.highlight_id = old.highlight_id);
  return null;
end $$;
revoke all on function public.story_highlights_cleanup() from public, anon, authenticated;

drop trigger if exists story_highlights_cleanup on public.story_highlight_items;
create trigger story_highlights_cleanup after delete on public.story_highlight_items
  for each row execute function public.story_highlights_cleanup();

/* ---------- 6) Denuncias: se suma "story" ---------- */

alter table public.reports drop constraint if exists reports_target_type_check;
alter table public.reports add constraint reports_target_type_check
  check (target_type in ('track', 'post', 'profile', 'comment', 'story'));
