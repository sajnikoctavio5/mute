-- MUTE · Venta de beats: un precio para el MP3 y otro para el WAV, y límites nuevos.
-- No borra datos: agrega dos columnas y cambia reglas de validación.
-- Límite: mínimo $100, sin máximo (si Octa elige otro, se cambia el 100 de abajo).

-- 1) Un precio por formato (vacío = ese formato no se vende)
alter table public.tracks
  add column if not exists price_mp3_ars integer,
  add column if not exists price_wav_ars integer;

-- Los beats pagos que ya existen pasan su precio a los formatos que tienen cargados.
update public.tracks set price_mp3_ars = price_ars
  where price_ars is not null and price_mp3_ars is null and master_mp3_path is not null;
update public.tracks set price_wav_ars = price_ars
  where price_ars is not null and price_wav_ars is null and master_wav_path is not null;

-- 2) Reglas nuevas (reemplazan las de la etapa 1: sale el tope de $20.000)
alter table public.tracks drop constraint if exists tracks_price_range;
alter table public.tracks drop constraint if exists tracks_paid_needs_master;

alter table public.tracks
  add constraint tracks_price_min check (
    (price_mp3_ars is null or price_mp3_ars >= 100) and (price_wav_ars is null or price_wav_ars >= 100)
  );

-- Cada formato con precio tiene que tener su archivo de venta.
alter table public.tracks
  add constraint tracks_format_needs_file check (
    (price_mp3_ars is null or master_mp3_path is not null) and (price_wav_ars is null or master_wav_path is not null)
  );

-- 3) price_ars pasa a ser el "precio desde" (el más barato de los dos). Lo calcula la base sola,
--    así siguen andando el feed y la regla de "beat pago = sin descarga libre".
create or replace function public.tracks_sync_price() returns trigger
language plpgsql set search_path = public as $$
begin
  new.price_ars := case
    when new.price_mp3_ars is null then new.price_wav_ars
    when new.price_wav_ars is null then new.price_mp3_ars
    else least(new.price_mp3_ars, new.price_wav_ars)
  end;
  return new;
end $$;

drop trigger if exists tracks_sync_price on public.tracks;
create trigger tracks_sync_price before insert or update on public.tracks
  for each row execute function public.tracks_sync_price();

-- 4) Permisos: el dueño carga los precios por formato.
--    (Si el navegador manda price_ars, el trigger lo pisa con el valor calculado.)
grant insert (price_mp3_ars, price_wav_ars) on public.tracks to authenticated;
grant update (price_mp3_ars, price_wav_ars) on public.tracks to authenticated;
