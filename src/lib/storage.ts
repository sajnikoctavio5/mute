import { SUPABASE_KEY, SUPABASE_URL, supabase } from "@/lib/supabase";

type Bucket = "audio" | "covers" | "masters";

/**
 * Sube un archivo a `{uid}/<prefijo><timestamp>.<ext>` (la única carpeta donde cada uno puede escribir).
 * Devuelve la ruta dentro del bucket.
 */
export async function uploadOwnFile(
  bucket: Bucket,
  uid: string,
  file: Blob,
  {
    ext,
    prefix = "",
    contentType,
    onProgress,
  }: { ext: string; prefix?: string; contentType: string; onProgress?: (fraction: number) => void },
) {
  const path = `${uid}/${prefix}${Date.now()}.${ext}`;
  if (onProgress && typeof XMLHttpRequest !== "undefined") {
    await uploadWithProgress(bucket, path, file, contentType, onProgress);
    return path;
  }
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

/**
 * Misma subida que la de Supabase (API de Storage), pero con XMLHttpRequest para saber cuánto falta:
 * fetch no informa el avance de lo que se envía. El archivo va en crudo con su tipo (no en formulario).
 */
async function uploadWithProgress(bucket: Bucket, path: string, file: Blob, contentType: string, onProgress: (f: number) => void) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new Error("permission denied: sin sesión");
  const url = `${SUPABASE_URL}/storage/v1/object/${bucket}/${path.split("/").map(encodeURIComponent).join("/")}`;
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    xhr.setRequestHeader("apikey", SUPABASE_KEY!);
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.setRequestHeader("Content-Type", contentType);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
        return;
      }
      let message = `Storage ${xhr.status}`;
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        message = body.message ?? body.error ?? message;
      } catch {
        /* respuesta sin JSON */
      }
      reject(new Error(message));
    };
    xhr.onerror = () => reject(new Error("network error"));
    xhr.send(file);
  });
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
