-- Créditos y versiones de un tema. Solo agrega columnas (no borra ni cambia datos).
--
-- 1) Créditos: lista opcional de quién hizo qué, por ejemplo
--    [{"role":"voz","username":"octavios"},{"role":"mezcla","name":"Juan"}]
--    role: produccion | voz | mezcla | master | letra | otro. username enlaza al perfil (@); name es para
--    alguien sin cuenta. Hasta 12. La edita el dueño del tema con la política que ya existe ("editar mis temas").
alter table public.tracks
  add column if not exists credits jsonb not null default '[]'::jsonb;

alter table public.tracks
  add constraint tracks_credits_valid
  check (jsonb_typeof(credits) = 'array' and jsonb_array_length(credits) <= 12);

-- 2) Versiones: la v2 (v3…) de un beat apunta a la primera versión. version_label es opcional ("v2", "mix nuevo").
alter table public.tracks
  add column if not exists version_of uuid references public.tracks(id) on delete set null,
  add column if not exists version_label text;

alter table public.tracks
  add constraint tracks_version_label_len check (version_label is null or char_length(version_label) <= 20),
  add constraint tracks_version_not_self check (version_of is null or version_of <> id);

create index if not exists tracks_version_of_idx on public.tracks (version_of) where version_of is not null;

-- Una versión solo puede colgar de un tema del mismo dueño, y siempre de la primera versión
-- (así no se arman cadenas v1 → v2 → v3, todas apuntan a v1).
create or replace function public.check_track_version()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  parent record;
begin
  if new.version_of is null then
    return new;
  end if;
  select user_id, version_of into parent from public.tracks where id = new.version_of;
  if not found or parent.user_id <> new.user_id then
    raise exception 'version_invalida: solo podés subir versiones de tus propios temas';
  end if;
  if parent.version_of is not null then
    raise exception 'version_invalida: las versiones cuelgan de la primera versión';
  end if;
  return new;
end;
$$;

drop trigger if exists tracks_check_version on public.tracks;
create trigger tracks_check_version
  before insert or update of version_of on public.tracks
  for each row execute function public.check_track_version();
