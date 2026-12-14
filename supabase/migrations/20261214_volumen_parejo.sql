-- Volumen parejo entre temas: el volumen percibido de cada tema, medido en el navegador al subirlo.
-- Solo guarda un número; los mp3 no se tocan. El reproductor baja el volumen de los temas más fuertes.
alter table public.tracks
  add column if not exists loudness_lufs numeric(5, 2);

alter table public.tracks
  add constraint tracks_loudness_lufs_ok
  check (loudness_lufs is null or loudness_lufs between -70 and 5);

-- El dueño lo manda al subir el tema. Se puede leer como el resto de las columnas públicas del tema.
grant insert (loudness_lufs) on public.tracks to authenticated;
grant select (loudness_lufs) on public.tracks to anon, authenticated;
