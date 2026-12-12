import { toast } from "sonner";

/** Comparte con el menú del celu; si no hay, copia el link. */
export async function shareLink(title: string, path: string) {
  const url = `${window.location.origin}${path}`;
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return;
    } catch {
      return; // canceló
    }
  }
  try {
    await navigator.clipboard.writeText(url);
    toast.success("Link copiado");
  } catch {
    toast.error("No se pudo copiar el link");
  }
}
