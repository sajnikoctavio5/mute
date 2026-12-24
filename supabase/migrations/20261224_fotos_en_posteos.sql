-- MUTE · Fotos en los posteos de Inicio (hasta 4 por posteo).
-- Agrega UNA columna opcional a `posts`. No borra ni cambia datos: los posteos que ya existen quedan sin fotos.
-- Las fotos van al bucket `covers`, que ya existe y ya tiene sus reglas (cada uno sube solo a su carpeta, máx 3 MB).
-- Los permisos para leer y publicar posteos ya cubren la columna nueva; una vez publicado, las fotos no se cambian.
-- Si se corre dos veces no rompe nada.

alter table public.posts
  add column if not exists images text[];

-- Entre 1 y 4 fotos, y todas de la carpeta de quien postea (nada de links de afuera ni archivos de otros).
alter table public.posts drop constraint if exists posts_images_check;
alter table public.posts
  add constraint posts_images_check check (
    images is null
    or (
      cardinality(images) between 1 and 4
      and array_ndims(images) = 1
      and array_position(images, null) is null
      and array_to_string(images, '|') ~ ('^' || user_id::text || '/[A-Za-z0-9._-]+(\|' || user_id::text || '/[A-Za-z0-9._-]+)*$')
    )
  );

-- Que la web vea la columna nueva enseguida.
notify pgrst, 'reload schema';
