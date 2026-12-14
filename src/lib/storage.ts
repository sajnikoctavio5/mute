import { supabase } from "@/lib/supabase";

type Bucket = "audio" | "covers" | "masters";

/**
 * Sube un archivo a `{uid}/<prefijo><timestamp>.<ext>` (la única carpeta donde cada uno puede escribir).
 * Devuelve la ruta dentro del bucket.
 */
export async function uploadOwnFile(
  bucket: Bucket,
  uid: string,
  file: Blob,
  { ext, prefix = "", contentType }: { ext: string; prefix?: string; contentType: string },
) {
  const path = `${uid}/${prefix}${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(bucket).upload(path, file, { contentType, upsert: false });
  if (error) throw error;
  return path;
}

/** Link de descarga temporal (5 min) de un archivo de venta propio (bucket privado `masters`). */
export async function ownMasterUrl(path: string, filename: string) {
  const { data, error } = await supabase.storage.from("masters").createSignedUrl(path, 300, { download: filename });
  if (error) throw error;
  return data.signedUrl;
}

/** Saca la ruta interna de una URL pública de Storage (o devuelve la ruta tal cual). */
export function storagePath(bucket: Bucket, pathOrUrl: string) {
  const marker = `/object/public/${bucket}/`;
  const i = pathOrUrl.indexOf(marker);
  if (i >= 0) return decodeURIComponent(pathOrUrl.slice(i + marker.length));
  return /^https?:\/\//.test(pathOrUrl) ? null : pathOrUrl;
}

/**
 * Borra un archivo propio. Si falla no corta nada: es limpieza.
 * Con `asAdmin`, borra aunque esté en la carpeta de otro (Storage solo lo permite a los admins).
 */
export async function removeOwnFile(
  bucket: Bucket,
  pathOrUrl: string | null | undefined,
  uid: string,
  asAdmin = false,
) {
  if (!pathOrUrl) return;
  const path = storagePath(bucket, pathOrUrl);
  if (!path || (!asAdmin && !path.startsWith(`${uid}/`))) return;
  await supabase.storage.from(bucket).remove([path]);
}
