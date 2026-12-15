"use client";

import Link from "next/link";
import { Plus, X } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { existingUsernames } from "@/lib/queries";
import type { Credit, CreditRole } from "@/lib/types";
import { useAsync } from "@/lib/use-async";
import { cn } from "@/lib/utils";

export const CREDIT_ROLES: { value: CreditRole; label: string }[] = [
  { value: "produccion", label: "Producción" },
  { value: "voz", label: "Voz" },
  { value: "mezcla", label: "Mezcla" },
  { value: "master", label: "Master" },
  { value: "letra", label: "Letra" },
  { value: "otro", label: "Otro" },
];
const roleLabel = (r: CreditRole) => CREDIT_ROLES.find((x) => x.value === r)?.label ?? "Otro";
export const MAX_CREDITS = 12;

/** Lo que escribís ("@octavios" o "Juan") pasa a crédito: con @ es un perfil, sin @ un nombre. */
export function toCredit(role: CreditRole, text: string): Credit | null {
  const t = text.trim();
  if (!t) return null;
  if (t.startsWith("@")) {
    const username = t.slice(1).replace(/[^a-zA-Z0-9_.]/g, "").slice(0, 30);
    return username ? { role, username } : null;
  }
  return { role, name: t.slice(0, 40) };
}
export function creditText(c: Credit) {
  return c.username ? `@${c.username}` : (c.name ?? "");
}

/** Zona de créditos en la página del tema: los @ enlazan al perfil si existe en MUTE. */
export function CreditsList({ credits }: { credits: Credit[] }) {
  const names = credits.map((c) => c.username ?? "").filter(Boolean);
  const real = useAsync(() => existingUsernames(names), [names.join(",")]);
  if (!credits.length) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <span className="section-label">Créditos</span>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
        {credits.map((c, i) => (
          <div key={i} className="contents">
            <dt className="data text-[11px] uppercase tracking-wider text-muted-foreground">{roleLabel(c.role)}</dt>
            <dd className="truncate">
              {c.username && real.data?.has(c.username.toLowerCase()) ? (
                <Link href={`/u/${c.username}`} className="font-medium text-primary hover:underline underline-offset-4">
                  @{c.username}
                </Link>
              ) : (
                <span>{creditText(c)}</span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Editor de créditos para el formulario de subir/editar: rol + "@usuario o nombre". Opcional. */
export function CreditsEditor({ value, onChange }: { value: { role: CreditRole; text: string }[]; onChange: (v: { role: CreditRole; text: string }[]) => void }) {
  const set = (i: number, patch: Partial<{ role: CreditRole; text: string }>) => onChange(value.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  return (
    <div className="flex flex-col gap-2">
      {value.map((row, i) => (
        <div key={i} className="flex items-center gap-2">
          <select
            value={row.role}
            onChange={(e) => set(i, { role: e.target.value as CreditRole })}
            aria-label="Rol"
            className="h-11 shrink-0 rounded-md border border-border bg-card px-2 text-sm"
          >
            {CREDIT_ROLES.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <Input
            value={row.text}
            onChange={(e) => set(i, { text: e.target.value })}
            placeholder="@usuario o nombre"
            aria-label="Quién"
            maxLength={41}
            className={cn("h-11 bg-card", row.text.trim().startsWith("@") && "text-primary")}
          />
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Sacar crédito" onClick={() => onChange(value.filter((_, j) => j !== i))}>
            <X strokeWidth={1.5} />
          </Button>
        </div>
      ))}
      {value.length < MAX_CREDITS && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="self-start"
          onClick={() => onChange([...value, { role: value.length ? "voz" : "produccion", text: "" }])}
        >
          <Plus strokeWidth={1.5} /> Agregar crédito
        </Button>
      )}
    </div>
  );
}
