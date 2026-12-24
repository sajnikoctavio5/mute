# MUTE — contexto del proyecto

> Este archivo lo lee Claude Code al arrancar. Resume TODO lo decidido hasta ahora (al 24/12/2026).
> Dueño: Octa (productor, Argentina). Socio: un amigo cantante/productor. Idioma: castellano rioplatense (voseo).

## 1. Qué es MUTE

Plataforma web **gratuita** para la escena **underground argentina**: conecta **productores (beatmakers) y cantantes**.
- Subís beats/temas (mp3), la gente los escucha, califica (0–5 ★), da likes y comenta con feedback (mezcla / melodía / drums).
- **Posteos** (24/12: el Tablón dejó de existir como sección): texto tipo tweet, con hasta 4 fotos y un tema adjunto, mezclados con los temas en Inicio. Opcional: "Busco cantante", "Busco beat" o "Colaboración", con postulaciones.
- Perfiles con contacto (IG, WhatsApp, Spotify), seguir usuarios, notificaciones.
- **Venta de beats** (publicada el 15/12): cada beat es Free o Pago, con precio por MP3 y WAV. Se paga con Mercado Pago (la plata va directo al productor; comisión de MUTE 0% en la beta). **Todavía no hubo una primera venta real.** Más adelante: puntos y planes pagos.
- **Chat 1 a 1** e **historias de 24 horas**.
- Se puede **entrar y escuchar sin cuenta**; la cuenta se pide recién al subir, comentar, calificar, seguir o contactar (aparece una hoja inferior "Necesitás una cuenta").
- **Mobile-first**: la mayoría la usa desde el celu.

Nombre: **MUTE** (antes "Mismo Palo", ya no se usa). Logo: palabra **MUTE** + una onda de barras que se corta en una línea plana naranja `#E4572E`.

## 2. Identidad visual (respetar siempre)

### Colores — menos marcos, más superficie (23/12/2026)
La interfaz es el equipo apagado y la música es lo que está prendido. Colores secos y cálidos, sin brillos ni grano. Los niveles se distinguen por color de superficie, no por borde. Dirección elegida por Octa el 22/12: **el sinte queda solo en los controles**.
| Uso | Hex | Token |
|---|---|---|
| Fondo (carbón cálido) | `#141310` | `background` |
| Superficie: reproductor, tarjetas, hojas | `#1F1D19` | `card`, `popover` |
| Elevado: campos, filtros, botones secundarios | `#2A2722` | `elevated`, `muted` |
| Activo / al pasar el mouse | `#38342D` | `raised`, `accent` |
| Líneas (solo entre posteos y filas de listas largas) | `#2D2A25` | `border`, `line` |
| Acento (naranja quemado): play, progreso, like, comprar, acción principal | `#E4572E` | `primary` |
| Texto sobre naranja (el blanco no llega al contraste) | `#141310` | `primary-foreground` |
| Crema: filtro activo | `#E3DCCB` | `chip`, `secondary`, `panel` |
| Texto principal | `#ECE7DC` | `foreground` |
| Texto secundario | `#A39C8F` | `muted-foreground` |
| Onda inactiva | `#6B6457` | `wave` |
| Verde LED (solo "nuevo", "en vivo" y el medidor) | `#8DBF6A` | `signal` |
| Cara de tecla y su canto | `#2A2823` / `#0D0C0A` | `key`, `key-edge` |

Reglas: borde solo para foco, error y opción elegida. Nada de cajas punteadas ni tarjetas dentro de tarjetas: si algo va adentro de una superficie, sube un nivel.

Los valores viven en `src/app/globals.css` (y en `src/lib/brand.ts` para íconos e imágenes para compartir). Nunca hex sueltos en componentes: usar los tokens. Excepción: la paleta de tapas (`src/lib/cover-icons.ts`), que son colores que elige el usuario.

### Tipografías
- **Logo y tapas tipográficas**: *Archivo* (variable), **ancho expandido** (`font-stretch: 125%`, utilidad `font-display-expanded`).
- **Títulos** (páginas, secciones, hojas, temas del feed, nombre del perfil): *Archivo* a ancho intermedio (112%), peso 650, mayúscula solo al principio (utilidad `font-heading`). Cambio del 23/12/2026.
- **Texto**: *Instrument Sans* (variable).
- **Datos** (BPM, tonalidad, tiempos, contadores): *JetBrains Mono*.
- **Escala de seis tamaños**: 12, 14, 16, 20, 28 y 40 px (`text-xs`, `sm`, `base`, `xl`, `title`, `hero`). No usar tamaños sueltos tipo `text-[13px]`; quedan afuera solo los contadores de los globitos y los rótulos de los controles.
- Se cargan con `next/font/google` en `src/app/layout.tsx`.

### Estilo (lo que el usuario pidió explícitamente)
- **Que NO parezca hecho por IA**: nada de degradados violetas, glows, emojis como íconos ni bordes súper redondeados.
- Íconos de línea finos (usar `lucide-react` o SVG propios). Radios chicos (4–10 px).
- Detalles tipo **estudio / DAW**: forma de onda con barras que se pintan de naranja al avanzar y datos en mono. Tags y filtros sobre superficie, sin borde.
- Botón play: círculo naranja con triángulo blanco.
- Etiquetas de sección y de campos en Instrument Sans 14 px, sin mayúsculas ni tracking (utilidad `section-label`). La serigrafía en mayúscula (`panel-label`) va **solo en controles de verdad**: perilla VOL, medidor y entrada. Nada de títulos con la última palabra en naranja.
- **Tapa automática** (`src/components/tracks/auto-cover.tsx`): los temas y playlists sin portada muestran un vinilo en los tonos de la interfaz, sin colores (Octa pidió algo simple el 23/12). Los surcos cambian apenas según el id. El título se escribe arriba solo en las grillas donde no aparece al lado (`showTitle`).
- Piezas de sinte (`src/components/synth/`): `Knob` (perilla accesible, se arrastra o con flechas; hoy es el VOL del reproductor de compu, que guarda el volumen general en `loudness-cache.ts`) y `VuMeter` (medidor de LEDs L/R, verde → crema → naranja). Utilidades: `key-face` (tecla de caja de ritmos que se hunde al tocar; el + Subir de la barra de abajo), `panel-rule` (división con marcas en las puntas). Botón principal con canto inferior más oscuro. Filtro activo en crema y sección actual en texto claro, sin LEDs.
- **Entrada** (`src/components/intro/`): el sinte se prende (LED POWER, suben las barras del logo, línea plana, aparece MUTE). 1,3 s, solo la primera vez por sesión (`sessionStorage`), salteable con un toque o una tecla, no aparece con "reducir movimiento". Es HTML + CSS del servidor con un script chico en el `<head>`: no hay parpadeo ni espera a JavaScript.
- El naranja va solo al play, al progreso, al like encendido, a comprar y a la acción principal (y al foco, el error y la opción elegida). No va en íconos decorativos, números del ranking ni palabras de títulos. Listas y feed sin tarjetas con borde: filas y líneas finas.
- "Ficha de estudio" en `/tema/[id]`: estilo · mood · bpm · tono en mono, en una grilla sin líneas.
- Portada en la página del tema: ~80% del ancho (máx. ~340 px), centrada; al tocarla se ve a pantalla completa.
- Reproductor mini fijo abajo (encima de la barra de navegación): portada, título, @usuario, play, siguiente; debajo una barra **arrastrable con el dedo** con tiempo a cada lado (la bolita crece y se pone naranja al arrastrar).
- Barra de navegación inferior: Inicio · Descubrir · [+ Subir, botón naranja] · Postear · Perfil. Buscar se abre desde Descubrir.
- Decoración de estudio que se mueve con el scroll (estilo páginas de producto de Apple): piano roll (`src/components/decor/piano-roll.tsx`; hoy no se usa en ninguna pantalla) y sinte "MUTE FB-1" (`synth-panel.tsx`), hechos con framer-motion. **Diseño propio**: no usar logos ni copiar la interfaz de FL Studio u otros DAWs (son marcas registradas). Respetan "reducir movimiento".
- **Compu (desde 1024 px)**: misma dirección, otra interfaz. Barra lateral fija a la izquierda (`src/components/layout/side-nav.tsx`: logo, Subí tu beat, Postear, secciones, cuenta; arranca achicada a solo íconos y, si la abrís, lo recuerda) en lugar de la barra de abajo; reproductor de ancho entero abajo tipo transporte de DAW (anterior · play · siguiente, barra de tiempo al centro); en Inicio, feed a la izquierda y columna fija a la derecha con el Ranking de la semana; en `/tema/[id]`, portada fija a la izquierda y datos a la derecha. Se maneja con las variables `--sidebar-w`, `--nav-h` y `--mini-player-h` de `globals.css`. En el celu no cambia nada.
- Nada de numerar secciones ("01", "02"…): Octa lo pidió explícitamente. El inicio es un feed continuo.
- **Inicio sin eslogan** (Octa, 23/12): se entra directo al feed, como en Instagram. Arriba de los géneros va la fila de historias. Evitar frases cliché y no prometer "gratis para siempre" (la fase 2 trae planes pagos).

## 3. Estado actual (lo que YA existe y funciona)

- **Web en producción**: https://mute-ar.vercel.app (dirección principal; https://mismo-palo.vercel.app sigue andando). Proyecto Vercel `mute-ar` (antes `mismo-palo`), equipo `octa-d7d8`.
- **Código**: GitHub `sajnikoctavio5/mute`. Rama `main` = producción (cada push se publica solo en Vercel). Desde el 16/12 cada cambio va en una rama propia con un PR a `main`; cada rama tiene su vista previa en `https://mute-ar-git-<rama>-octa-d7d8.vercel.app`. La rama `next` quedó atrás de `main`: lo único suyo que falta publicar es la tarjeta para historias de Instagram (PR #5). Las vistas previas usan la base de producción.
- **Stack actual** (desde el 12/12/2026; antes era React + Vite): Next.js 16 (App Router, Turbopack, `cacheComponents`) + React 19 + TypeScript + Tailwind 4 + shadcn/ui (tema oscuro propio) + framer-motion + wavesurfer.js + vaul (hojas inferiores) + sonner (avisos) + three.js con @react-three/fiber (sinte en 3D) + signalsmith-stretch (tono y tempo) + @supabase/supabase-js 2.
  - Las pantallas son componentes cliente; los hooks que leen la URL (`useParams`, `useSearchParams`, `usePathname`) van dentro de `<Suspense>`.
  - Lecturas en `src/lib/queries.ts`, escrituras en `src/lib/actions.ts`, errores en castellano con `friendlyError()` (`src/lib/format.ts`).
  - Rutas de servidor en `src/app/api/`: Mercado Pago (`mp/*`, `checkout`, `orders/sync`, `download`), IA con Gemini (`ia/*`) y `video-link`. Usan la clave secreta de Supabase, que solo está en Vercel.
  - PWA a mano: `src/app/manifest.ts` + `public/sw.js` (solo se registra en producción) + guardado offline en `src/lib/offline.ts`.
  - `vercel.json` fuerza `framework: nextjs` (el proyecto de Vercel figura como Vite).
- **git en la compu de Octa**: instalado en `C:\Program Files\Git\cmd\git.exe` (puede no estar en el PATH de la terminal de Claude). Para entrar a GitHub usar `git -c credential.gitHubAuthModes=device push` (el login por navegador se colgó).
- **Base de datos / auth / archivos**: Supabase, proyecto `mismo-palo` (ref `imemjivrmpmxslopqdux`, región São Paulo).
- Login: mail + contraseña (con confirmación por mail) y **Google** (ya configurado).
- ⚠️ Los mails de Supabase por defecto solo llegan a miembros del equipo: hace falta **dominio propio + Resend (SMTP)** antes del lanzamiento.

### Variables de entorno (locales en `.env.local`, NUNCA en el código ni en este archivo)
```
NEXT_PUBLIC_SUPABASE_URL=https://imemjivrmpmxslopqdux.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable key: Supabase → Project Settings → API>
```
En Vercel siguen cargadas con los nombres viejos (`VITE_SUPABASE_URL` y `VITE_SUPABASE_KEY`): `next.config.ts` las copia a los nombres `NEXT_PUBLIC_` si estos no existen, así que no hace falta tocar Vercel.

Solo en Vercel, para las rutas de servidor (nunca en el código ni en el chat): `SUPABASE_SECRET_KEY`, `MP_CLIENT_ID`, `MP_CLIENT_SECRET`, `MP_TOKEN_ENCRYPTION_KEY` (no cambiarla nunca: con ella se guardan cifradas las cuentas de Mercado Pago), `MP_OAUTH_REDIRECT_URI`, `MP_FEE_PERCENT` (comisión, hoy 0) y `GEMINI_API_KEY`.

En Supabase → Authentication → URL Configuration → Redirect URLs tiene que estar `https://mute-ar-*-octa-d7d8.vercel.app/**` (para el login en las vistas previas; antes el prefijo era `mismo-palo-`). Falta confirmar en el panel que esté el nuevo. Al conectar el dominio propio, sumarlo ahí y cambiar el Site URL.

## 4. Base de datos (Supabase) — YA CREADA, no recrear

**Importante: la base ya está en producción con datos. No borres ni recrees tablas.** Cualquier cambio de esquema va como migración nueva y se le muestra a Octa antes de aplicarla.

### Tablas (schema `public`)
| Tabla | Columnas | Notas |
|---|---|---|
| `profiles` | id (= auth.users.id), username (único, `^[a-z0-9_.]{3,24}$`), display_name, role (`productor`/`artista`/`ambos`), city, styles text[], bio, avatar_url, instagram, whatsapp, spotify, created_at | **`city` es privada**: anon/authenticated NO pueden leerla (permiso por columna). Usar `rpc('my_city')` para la propia y `rpc('users_in_city', {q})` para filtrar. Nunca `select('*')` en profiles: listar columnas. |
| `tracks` | id, user_id → profiles, title (1–80), bpm (40–250), musical_key (≤8), style (≤30, texto libre), mood (≤30, texto libre), audio_path, cover_path, plays, avg_stars numeric(2,1), ratings_count, likes_count, allow_download bool, created_at. **Venta:** price_mp3_ars, price_wav_ars (≥100, vacío = no se vende), price_ars ("desde", lo calcula la base), master_mp3_path, master_wav_path (bucket `masters`), sales_count, accepts_points, views_count (los dos últimos sin uso todavía). **Otros:** is_private, kind (`beat`/`cancion`/`sample`), video_url (YouTube, TikTok o Instagram), loudness_lufs, credits jsonb, version_of, version_label, feed_at (lugar en Inicio) | `avg_stars`, `ratings_count`, `likes_count` los mantienen triggers. El usuario solo puede actualizar: title, bpm, musical_key, style, mood, cover_path, allow_download, is_private, kind, video_url, precios, accepts_points y los archivos de venta. Un tema privado solo lo ve su dueño, pero el mp3 sigue en un bucket público. |
| `ratings` | track_id, user_id, stars (0–5), created_at | PK (track_id, user_id). Upsert. |
| `likes` | track_id, user_id, created_at | PK compuesta. |
| `comments` | id, track_id, user_id, parent_id (respuestas, 1 nivel), body (1–500), fb_mix, fb_melody, fb_drums (1–5 opcionales), at_seconds (marca en la onda), counts_as_feedback (suma Respeto, lo pone la base), created_at | Si el dueño del tema bloqueó al usuario, no puede comentar (RLS). |
| `follows` | follower_id, followee_id, created_at | No te podés seguir a vos mismo. |
| `posts` | id, user_id, body (≤500), kind (`cantante`/`beat`/`colab`/`otro` = posteo común), style, track_id (tema adjunto, propio o ajeno), images text[] (1–4 rutas de `covers`, en la carpeta propia), closed bool, created_at | El autor puede editar `closed` y `body`. Las fotos no se cambian una vez publicadas. `images` viene de `20261224_fotos_en_posteos.sql` (aplicada el 24/12). |
| `post_replies` | id, post_id, user_id, body (1–500), track_id, created_at | No se puede responder si el posteo está cerrado o el autor te bloqueó. |
| `notifications` | id, user_id (destinatario), actor_id, type (`like`/`comment`/`reply`/`follow`/`rating`/`post_reply`/`sale`/`credit`), track_id, post_id, stars, detail (rol del crédito), read, created_at | Las crean triggers; el usuario solo lee y marca `read`. |
| `blocks` | blocker_id, blocked_id, created_at | |
| `conversations` (chat) | id, user_a, user_b (user_a < user_b, par único), last_message_at, last_message_preview, last_sender_id | Solo la ven sus dos miembros. Se crea con `rpc('start_conversation', {other})`. Migración `20261216_chat_y_notificaciones.sql`. |
| `messages` (chat) | id, conversation_id, sender_id, recipient_id (lo pone la base), body (≤1000), track_id (tema compartido), created_at, read_at | Insert solo como vos y si no hay bloqueo; el que recibe solo puede tocar `read_at` (`rpc('mark_conversation_read', {conv})`); el que manda puede borrar ("anular envío"). 20/min. Tiempo real activado. |
| `stories` (historias) | id, user_id, track_id (tema de MUTE) **o** audio_path (fragmento nuevo) + title, cover_path, caption (≤150), start_s, duration_s (3–30), peaks (hasta 64 barras 0–100), created_at, expires_at (+24 h, lo pone la base) | Migración `20261223_historias.sql` (aplicada el 23/12). Vencida la ve solo su dueño ("Archivo"), salvo que esté en una destacada. No se editan. 15/hora. |
| `story_highlights` / `story_highlight_items` | destacadas del perfil (name ≤20) y qué historias tiene cada una | Quedan para siempre. Hasta 30 por persona y 100 historias cada una; si se vacía, se borra sola. |
| `story_views` | story_id, viewer_id, created_at | La ven solo quien miró y quien subió la historia ("Visto por"). |
| `playlists` / `playlist_tracks` | name, description, cover_path, is_public / track_id, position, added_at | Hasta 50 por persona y 300 temas cada una. |
| `cart_items` | user_id, track_id, format (`mp3`/`wav`), created_at | Carrito. |
| `orders` / `order_items` | buyer_id, seller_id, status, total_ars, fee_ars, mp_preference_id, mp_payment_id, paid_at / track_id, format, title, price_ars | Una orden por vendedor. Las escribe solo el servidor. |
| `mp_sellers` / `mp_oauth_states` | cuenta de Mercado Pago conectada (tokens cifrados) / estados del login con MP | Solo servidor. |
| `play_events` | id, track_id, listener_id, created_at | Una fila por escucha (la crea un trigger). Se lee solo con las funciones de estadísticas. |
| `ai_usage` | id, user_id, kind (`letra`/`etiquetas`), created_at | Límite diario de la IA: 30 letras y 20 sugerencias por persona. Solo servidor. |
| `reports` | id, reporter_id, target_type (`track`/`post`/`profile`/`comment`/`story`), target_id, reason (1–500), created_at | Solo admins las leen. |
| `feedback` (beta) | id, user_id (nullable), kind (`bug`/`idea`/`otro`), body, page, device, created_at | Cualquiera puede mandar; solo admins leen. |
| `admins` | user_id, created_at | Octa es admin. Se gestiona solo desde SQL. |

### Reglas de seguridad (RLS) en general
- Todas las tablas tienen RLS activado. Lectura pública en contenido (tracks, comments, likes, follows, posts, post_replies, profiles sin city).
- Escribir/borrar: solo lo propio. Admins (`is_admin()`) pueden borrar temas, posteos, comentarios, respuestas y archivos.
- Permisos de `tracks` **columna por columna** (`20261225_permisos_de_temas.sql`, **pendiente de aplicar**): deja editar credits y version_label, y al subir no se pueden mandar plays, likes, estrellas, vistas, ventas ni fechas. Una columna nueva que cargue el usuario necesita su propio `grant insert (columna)` y, si se edita, `grant update (columna)`.

### Funciones (RPC) y triggers
- `increment_play(p_track uuid)`: suma un play (pública a propósito).
- `is_admin()`, `is_blocked_by(owner uuid)`, `my_city()`, `users_in_city(q text)`, `delete_my_account()` (borra la cuenta del usuario logueado).
- Estadísticas: `my_stats_daily`, `my_stats_by_track` (días en hora de Argentina). Respeto: `respect_summary`, `feedback_activity`. Chat: `start_conversation`, `mark_conversation_read`. Venta: `my_mp_connection`, `sellers_can_charge`.
- Triggers: promedio de ratings, contador de likes, notificaciones, anti-spam (`rate_limit`: 8 comentarios/min, 5 posteos/10 min, 10 temas/hora, 8 respuestas/min; el error trae el texto "rate_limit").

### Storage
- Bucket `audio` (público, máx 15 MB, solo `audio/mpeg`).
- Bucket `covers` (público, máx 3 MB, imágenes). Portadas, fotos de perfil (`{uid}/avatar-<timestamp>.jpg`), tapas de playlists y fotos de posteos (`{uid}/post-<n>-<timestamp>.jpg`).
- Bucket `masters` (**privado**, máx 50 MB, mp3 y wav): los archivos de venta. Se bajan solo después de comprar.
- Rutas siempre `{user_id}/<timestamp>.<ext>`: solo se puede subir/borrar en la carpeta propia. No hay permiso de UPDATE: para reemplazar, subir con nombre nuevo y borrar el viejo.
- Las imágenes se comprimen en el navegador antes de subir (máx 1000 px; avatar recortado a 512×512).

### Trampa conocida de PostgREST (¡importante!)
`tracks` y `profiles` están unidas por varios caminos (ratings, likes, comments, posts, notifications), así que el embed simple `profiles(...)` desde `tracks` da **error 300 (ambiguo)**. Usar siempre el nombre de la FK:
- `profiles!tracks_user_id_fkey(username,display_name)`
- `profiles!posts_user_id_fkey(username)`, `tracks!posts_track_id_fkey(id,title)`
- `profiles!comments_user_id_fkey(username)`, `profiles!post_replies_user_id_fkey(username)`
- `actor:profiles!notifications_actor_id_fkey(...)`, `track:tracks!notifications_track_id_fkey(title)`

## 5. Pantallas y funciones actuales

- `/` Inicio: chips de género fijos arriba y **feed continuo tipo Instagram** (autor, portada de borde a borde en el celu o vinilo si no hay portada, play con onda liviana, like, comentar y compartir) que carga de a 8 al llegar al final. Temas y posteos van mezclados por fecha en una sola lista (`useFeed` en `src/app/page.tsx`; los temas usan `feed_at`, así vale el empujón de Respeto), también al filtrar por género. Intercalados: **Ranking de la semana** en el celu, después del tercer posteo (puntaje = likes de 7 días × 3 + plays) y el sinte con llamada a subir. En compu el ranking va en la columna derecha. Campanita de notificaciones con contador.
- **Historias** (`src/components/stories/`, `src/lib/stories.ts`, `src/lib/story-audio.ts`): fila de círculos arriba de Inicio (la tuya, después las que no escuchaste). Anillo crema = sin escuchar, apagado = vista, un tramo por fragmento. Visor a pantalla completa: avanza solo, tocar pasa o vuelve, apretar pausa, deslizar cambia de persona o cierra. No cuenta como play y pausa el reproductor mientras está abierto. Se crean en `/historia/nueva` (`?tema=<id>` arranca con un tema): tema público de MUTE o mp3 nuevo, del que se corta y sube **solo el fragmento** (`src/lib/mp3-cut.ts`). Destacadas y archivo en el perfil.
- `/tema/[id]`: portada (zoom), título, tags (estilo, mood, BPM, tonalidad), reproductor con onda arrastrable, like ♥, calificación 0–5, Compartir, Guardar sin conexión, Descargar (si el dueño lo permite), Contactar, Denunciar, comentarios con respuestas y puntaje. Si es tuyo: Editar (título, BPM, tono, estilo, mood, portada, permitir descarga) y Borrar.
- `/u/[username]`: perfil (sin ciudad), seguidores/seguidos/temas, Seguir, Contactar (muestra IG/WhatsApp/Spotify), Compartir, Denunciar, Bloquear; si es tuyo: Editar perfil, Salir, Guardados, Panel de denuncias (admin).
- `/descubrir`: buscador arriba, accesos rápidos, filas tipo Spotify (Para vos, Subiendo, Del mismo palo, Productores nuevos, Lo nuevo, Volvé a escuchar), géneros (`?genero=X`) y mosaico tipo lupa. "Para vos" usa lo que escuchaste en ese dispositivo.
- `/buscar`: texto (temas y personas), género (incluye los creados por usuarios), BPM por rangos, tonalidad, ciudad (vía RPC), moods, tipo de tema.
- `/subir`: mp3 ≤15 MB, portada opcional, título, BPM, tonalidad, estilo y mood con opción **"+ Otro"** (texto libre), permitir descarga. También: tipo (beat, canción terminada o sample), autodetectar BPM y tono en el navegador (`src/lib/key-bpm.ts`), estilo y mood sugeridos por IA, creador de portadas, tema privado, precio por formato y archivos de venta, créditos y versiones, videoclip por link.
- **Editar tema** (pestaña en `/tema/[id]`, para practicar sobre el beat): tono, tempo, loop, letra con ayuda de IA, tomas y separación de stems en el navegador.
- `/playlists` y `/playlist/[id]`: playlists propias, públicas o privadas.
- `/estadisticas` (`?tema=<id>&dias=7|30|90`): escuchas, likes, comentarios y calificaciones por día de tus temas.
- **Venta**: `/carrito`, `/compras` (descargar lo comprado) y `/vender` (Cobros: conectar Mercado Pago). Un pago por vendedor.
- **Respeto**: comentar el tema de otro suma 1 (uno por tema, las respuestas no cuentan). Con 3 desde tu último tema, el próximo sale con 6 horas de empujón en Inicio. Comentar es libre, sin topes ni mínimo. Los bloques Respeto y Monitor se sacaron del perfil el 18/12.
- `/postear`: texto, fotos (se achican en el navegador), tema adjunto (propio o de otro) y, si buscás a alguien, qué buscás y estilo. `/posteo/[id]`: el posteo con sus respuestas o postulaciones; marcar resuelto. `/tablon` y `/tablon/[id]` redirigen a Inicio y a `/posteo/[id]`.
- `/entrar`: Google + mail/contraseña, reenvío de confirmación, recuperar contraseña. `/clave`: nueva contraseña.
- `/perfil/completar`: onboarding y editar perfil (rol, foto con recorte circular y zoom, nombre, usuario, ciudad privada, estilos, bio, redes), borrar cuenta.
- `/notificaciones`: tipo Instagram, agrupadas en Hoy / Esta semana / Este mes / Antes; likes al mismo tema juntos ("a, b y 3 más"), botón Seguir en los seguidores nuevos, portada a la derecha. Avisos nuevos: venta (`sale`) y "grabó sobre tu beat" / créditos (`credit`).
- `/mensajes` (bandeja) y `/mensajes/[id]` (chat 1 a 1 en tiempo real, mandar temas con play, "Visto", anular envío). Botón "Mensaje" en los perfiles. Globitos de no leídos con `useActivity()` (`src/lib/activity.ts`, Supabase Realtime); lógica del chat en `src/lib/chat.ts`, piezas en `src/components/chat/`.
- `/guardados` (offline), `/beta` (feedback), `/admin` (denuncias: descartar o borrar el contenido, con sus archivos; feedback: leer y archivar), `/legal` (términos y privacidad, borrador; sin mail de contacto todavía: manda a `/beta`).
- Probado con cuenta real en producción: entrar, like, comentar, subir. **Falta probar**: calificar, seguir, postear.
- Reproductor global con cola (sigue con el siguiente tema), controles en pantalla bloqueada (Media Session), cuenta plays una vez por sesión.
- PWA: instalable, abre sin internet, muestra lo último visto, temas guardados offline.
- Textos en castellano con voseo ("Subí tu beat", "Necesitás una cuenta"), tono cercano, del under.

### Géneros y moods base
- Géneros: Trap, Drill, Rage, Plugg, PluggnB, Jerk, RKT, Reggaetón, Dembow, R&B, Hip Hop, Boom Bap, Phonk, Hyperpop, Afrobeats, Cumbia, Lo-fi, Pop, Electrónica, Otro (+ los que creen los usuarios).
- Moods: Dark, Sad, Chill, Hype, Money, Fronteo, Love, Party, Agresivo, Melódico, Bouncy, Nostalgia (+ los de usuarios).

## 6. Kanban — lo que falta (63 de 93 tareas hechas)

El Kanban vive en `kanban.py` + `tareas.csv` (Octa corre el script en su compu). **Regla: cuando se actualice el Kanban, modificar solo `tareas.csv` y no regenerar el PDF.**

Pendiente / en curso:
- **T002** Definir roles entre Octa y su socio.
- **T007** Validar nombre MUTE (dominio, @ en redes, INPI).
- **T010 / T083** Términos y Privacidad: revisión legal y mail de contacto.
- **T017–T020** Diseño final en Figma (archivo "Plataforma de beats - Wireframes MVP"); el diseño final hoy está aplicado en la web.
- **T021–T022** Pruebas con 5 usuarios reales y ajustes.
- **T030** Comprar dominio y conectarlo a Vercel → **T031** SMTP con Resend → **T058** resumen de notificaciones por mail.
- **T036** Datos de ejemplo para la beta. **T037** Backups.
- **T043** Cambiar mail desde la cuenta.
- **T074** Vercel Analytics: `@vercel/analytics` ya está en `src/app/layout.tsx`; falta que Octa lo active en el panel de Vercel (proyecto → Analytics → Enable).
- **T076** Accesibilidad (seguir revisando).
- **T078 / T079 / T080 / T085 / T086** Lanzamiento: cuentas de IG/TikTok, DMs a 30 "fundadores", beta cerrada, métricas. Plan en el Google Doc "MUTE — Plan de lanzamiento y beta".
- **T092** Retos semanales (el ranking ya está).
- **Venta**: primera venta real y texto de licencia (borrador enviado a Octa, sin ok).
- **PR #5**: pasar a `main` la tarjeta para compartir en historias de Instagram.
- **Rediseño**: etapas 2 a 5 (ver historial).
- **Más adelante**: puntos, planes pagos, notificaciones push, tag de voz en descargas, suspender usuarios desde el panel. El chat y la venta ya están.

## 7. Reglas para trabajar en este proyecto

1. Hablarle a Octa en castellano rioplatense, simple: no es programador experto. Explicar qué hace él cuando hace falta un paso manual (paneles de Supabase, Vercel, Google Cloud).
2. Mobile-first siempre; probar en ancho 390 px.
3. Respetar la paleta y tipografías de la sección 2. Nada de estética genérica de IA.
4. No tocar la base de producción sin mostrar antes el SQL. Nunca borrar datos.
5. No poner claves privadas (service_role, API keys de Resend, etc.) en el código ni en git.
6. Mensajes de error amigables en castellano (ej.: rate_limit → "Vas muy rápido, esperá un ratito").
7. Antes de dar algo por terminado: que compile (`npm run build`) sin errores.
8. Los cambios van en una rama con PR a `main`. Octa pidió (15/12) publicar directo, sin mandarle la vista previa, salvo cosas riesgosas como pagos o migraciones.
9. Archivos con tildes: escribirlos con la herramienta Write/Edit. En Windows PowerShell 5.1, `Get-Content`/`Set-Content` sin encoding rompen los acentos.
