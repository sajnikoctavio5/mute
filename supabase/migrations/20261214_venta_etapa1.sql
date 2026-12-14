-- MUTE · Venta de beats, etapa 1: precio y archivos de venta protegidos.
-- SOLO AGREGA: no borra ni recrea nada. Los temas que ya existen quedan como Free (price_ars vacío).
-- Se puede correr una sola vez en Supabase → SQL Editor.

-- 1) Columnas nuevas en tracks
alter table public.tracks
  add column if not exists price_ars integer,
  add column if not exists accepts_points boolean not null default false,
  add column if not exists master_mp3_path text,
  add column if not exists master_wav_path text,
  add column if not exists views_count integer not null default 0,
  add column if not exists sales_count integer not null default 0;

-- Precio: vacío = Free; si tiene valor, entre $100 y $20.000 (pesos enteros).
alter table public.tracks
  add constraint tracks_price_range check (price_ars is null or price_ars between 100 and 20000);

-- Un beat pago no puede tener la descarga libre del mp3 público.
alter table public.tracks
  add constraint tracks_paid_no_free_download check (price_ars is null or allow_download = false);

-- Un beat pago necesita al menos un archivo de venta (mp3 o wav).
alter table public.tracks
  add constraint tracks_paid_needs_master check (price_ars is null or master_mp3_path is not null or master_wav_path is not null);

-- Los archivos de venta tienen que estar en la carpeta del dueño del tema.
alter table public.tracks
  add constraint tracks_master_own_folder check (
    (master_mp3_path is null or master_mp3_path like user_id::text || '/%')
    and (master_wav_path is null or master_wav_path like user_id::text || '/%')
  );

-- Lo que el dueño puede cargar y editar (views_count y sales_count NO: los van a mantener la base y el servidor).
grant insert (price_ars, accepts_points, master_mp3_path, master_wav_path) on public.tracks to authenticated;
grant update (price_ars, accepts_points, master_mp3_path, master_wav_path) on public.tracks to authenticated;

-- 2) Bucket privado para los archivos de venta (mp3 y wav, hasta 50 MB)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('masters', 'masters', false, 52428800,
        array['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave', 'audio/vnd.wave'])
on conflict (id) do nothing;

-- Subir, ver y borrar: solo en tu propia carpeta. Nadie más los lee desde el navegador
-- (los compradores van a descargar con un link firmado que da el servidor, en la etapa 2).
create policy "masters: subir a mi carpeta" on storage.objects for insert to authenticated
  with check (bucket_id = 'masters' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "masters: ver mi carpeta" on storage.objects for select to authenticated
  using (bucket_id = 'masters' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "masters: borrar de mi carpeta" on storage.objects for delete to authenticated
  using (bucket_id = 'masters' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "masters: admins borran" on storage.objects for delete to authenticated
  using (bucket_id = 'masters' and (select public.is_admin()));
