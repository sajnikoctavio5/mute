-- Permisos de los temas. Solo cambia permisos: no toca datos, tablas ni columnas. Se puede correr más de una vez.
--
-- 1) Editar créditos y nombre de versión. Los permisos de edición de `tracks` van columna por columna, y
--    20261215_creditos_y_versiones.sql agregó estas dos sin darles permiso: guardar un tema con créditos
--    fallaba con "permission denied for table tracks".
--    Quién puede editar no cambia: solo el dueño (política "editar mis temas").
grant update (credits, version_label) on public.tracks to authenticated;

-- 2) Subir un tema: solo se pueden mandar los datos que carga la persona. Hasta ahora el permiso era sobre la
--    tabla entera, así que se podía subir un tema con plays, likes, estrellas, vistas o ventas inventadas, o con
--    una fecha cambiada (que además esquivaba el límite de temas por hora).
--    Esas columnas las siguen llenando la base (valores por defecto y triggers) y el servidor.
--    Sin cuenta no se sube nada: ya lo frenaba la política, ahora tampoco tiene el permiso.
begin;

-- Sacar el permiso de la tabla también saca los de cada columna, por eso abajo van todas.
revoke insert on public.tracks from anon, authenticated;

grant insert (
  user_id, title, bpm, musical_key, style, mood, kind,
  audio_path, cover_path, video_url, loudness_lufs,
  allow_download, is_private, credits, version_of, version_label,
  price_ars, price_mp3_ars, price_wav_ars, accepts_points, master_mp3_path, master_wav_path
) on public.tracks to authenticated;

commit;

-- De acá en más: una columna nueva de `tracks` que cargue el usuario necesita su propio
-- grant insert (columna) y, si se puede editar, grant update (columna).
