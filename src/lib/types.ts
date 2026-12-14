export type ProfileLite = {
  username: string;
  display_name: string | null;
  avatar_url: string | null;
};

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
  created_at: string;
  profile: ProfileLite | null;
};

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
  author: (Partial<ProfileLite> & { username: string }) | null;
  track: { id: string; title: string } | null;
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
  type: "like" | "comment" | "reply" | "follow" | "rating" | "post_reply";
  track_id: string | null;
  post_id: string | null;
  stars: number | null;
  read: boolean;
  created_at: string;
  actor: ProfileLite | null;
  track: { title: string } | null;
};
