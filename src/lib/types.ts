export type ProfileLite = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

/** Qué es lo que se subió. Los temas viejos son "beat". */
export type TrackKind = "beat" | "cancion" | "sample";

export type Track = {
  id: string;
  user_id: string;
  title: string;
  bpm: number | null;
  musical_key: string | null;
  style: string | null;
  mood: string | null;
  audio_path: string;
  cover_path: string | null;
  plays: number;
  avg_stars: number | null;
  ratings_count: number;
  likes_count: number;
  allow_download: boolean;
  /** "Precio desde": el más barato entre MP3 y WAV (lo calcula la base). Vacío = Free. */
  price_ars: number | null;
  /** Precio de cada formato en pesos (desde $100). Vacío = ese formato no se vende. */
  price_mp3_ars: number | null;
  price_wav_ars: number | null;
  /** Archivos de venta en el bucket privado `masters` (el navegador solo puede leer los propios). */
  master_mp3_path: string | null;
  master_wav_path: string | null;
  /** Solo lo ve su dueño. Puede faltar si la base todavía no tiene la columna. */
  is_private?: boolean;
  created_at: string;
  /** Lugar en el feed: fecha de subida + el empujón de Respeto, si lo ganó. Solo viene en Inicio. */
  feed_at?: string;
  profile: ProfileLite | null;
  /** Créditos opcionales (producción, voz, mezcla…). Faltan si la base todavía no tiene la columna. */
  credits?: Credit[];
  /** Si es una versión nueva (v2…), el id de la primera versión. */
  version_of?: string | null;
  version_label?: string | null;
  /** Beat, canción terminada o sample. Falta si la base todavía no tiene la columna (= beat). */
  kind?: TrackKind;
  /** Link a un videoclip en YouTube, TikTok o Instagram. Falta si la base todavía no tiene la columna. */
  video_url?: string | null;
};

export type CreditRole = "produccion" | "voz" | "mezcla" | "master" | "letra" | "otro";
/** Un crédito: con `username` enlaza a un perfil de MUTE (@); con `name`, alguien sin cuenta. */
export type Credit = { role: CreditRole; username?: string; name?: string };

/** Perfil público: SIN la columna city (es privada). */
export type Profile = ProfileLite & {
  id: string;
  role: "productor" | "artista" | "ambos" | null;
  styles: string[] | null;
  bio: string | null;
  instagram: string | null;
  whatsapp: string | null;
  spotify: string | null;
  created_at: string;
};

export type Comment = {
  id: string;
  body: string;
  parent_id: string | null;
  fb_mix: number | null;
  fb_melody: number | null;
  fb_drums: number | null;
  /** Segundo del tema al que apunta el comentario ("en 0:42…"). Solo comentarios principales. */
  at_seconds?: number | null;
  created_at: string;
  user_id: string;
  author: ProfileLite | null;
};

export type Post = {
  id: string;
  user_id?: string;
  body: string;
  kind: "cantante" | "beat" | "colab" | "otro";
  style: string | null;
  closed: boolean;
  created_at: string;
  /** Fotos (rutas en el bucket covers). Falta si la base todavía no tiene la columna. */
  images?: string[] | null;
  author: ProfileLite | null;
  /** Tema adjunto: propio, o uno ajeno sobre el que se opina. */
  track: Track | null;
  replies?: { count: number }[];
};

export type PostReply = {
  id: string;
  post_id: string;
  user_id: string;
  body: string;
  created_at: string;
  author: ProfileLite | null;
  track: { id: string; title: string } | null;
};

export type Notification = {
  id: string;
  type: "like" | "comment" | "reply" | "follow" | "rating" | "post_reply" | "sale" | "credit";
  track_id: string | null;
  post_id: string | null;
  stars: number | null;
  read: boolean;
  created_at: string;
  /** Detalle corto (rol del crédito). Falta si la base todavía no tiene la columna. */
  detail?: string | null;
  actor: (ProfileLite & { id?: string }) | null;
  track: { title: string; cover_path?: string | null } | null;
};

export type Playlist = {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  cover_path: string | null;
  is_public: boolean;
  created_at: string;
  updated_at: string;
  owner: ProfileLite | null;
  /** Cantidad de temas (viene de playlist_tracks(count)). */
  items?: { count: number }[];
  /** Tapas de los primeros temas, para el mosaico automático. */
  preview?: { track: { cover_path: string | null } | null }[];
};
