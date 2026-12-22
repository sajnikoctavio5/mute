-- MUTE · Videoclip por link (YouTube, TikTok o Instagram).
-- Agrega UNA columna opcional a `tracks`. No borra ni cambia datos: los temas que ya existen quedan sin video.
-- El video NO se sube a Supabase: se guarda solo el link y se muestra embebido.
-- Si se corre dos veces no rompe nada.

alter table public.tracks
  add column if not exists video_url text;

-- Solo links https de YouTube, TikTok o Instagram (la app guarda el link limpio)
alter table public.tracks drop constraint if exists tracks_video_url_check;
alter table public.tracks
  add constraint tracks_video_url_check check (
    video_url is null
    or (
      length(video_url) <= 300
      and video_url ~ '^https://(www\.)?(youtube\.com|youtu\.be|tiktok\.com|instagram\.com)/[^[:space:]]+$'
    )
  );

-- Que se pueda leer (la tabla tiene permisos por columna)
grant select (video_url) on public.tracks to anon, authenticated;

-- El dueño lo carga al subir y lo puede cambiar después
grant insert (video_url) on public.tracks to authenticated;
grant update (video_url) on public.tracks to authenticated;
