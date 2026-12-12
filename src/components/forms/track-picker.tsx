"use client";

import { useAccountGate } from "@/components/auth/account-gate";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getMyTrackOptions } from "@/lib/queries";
import { useAsync } from "@/lib/use-async";

const NONE = "ninguno";

/** Elegir uno de tus temas para adjuntar (posteo o respuesta del tablón). */
export function TrackPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { session } = useAccountGate();
  const uid = session?.user.id;
  const { data } = useAsync(() => (uid ? getMyTrackOptions(uid) : Promise.resolve([])), [uid]);
  const options = data ?? [];

  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)}>
      <SelectTrigger className="h-11 w-full rounded-md bg-card data-[size=default]:h-11 dark:bg-card" aria-label="Tema adjunto">
        <SelectValue />
      </SelectTrigger>
      <SelectContent className="max-h-72">
        <SelectItem value={NONE}>{options.length ? "Sin tema adjunto" : "No tenés temas subidos"}</SelectItem>
        {options.map((t) => (
          <SelectItem key={t.id} value={t.id}>
            {t.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
