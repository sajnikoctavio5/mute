"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { inputClass } from "@/components/forms/field";
import { ChipButton } from "@/components/mute/tag";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * Chips para elegir una opción, con "+ Otro" para escribir una nueva (texto libre, máx. 30).
 * Tocar el chip elegido lo deselecciona.
 */
export function ChoiceWithOther({
  options,
  value,
  onChange,
  label,
  placeholder = "Escribilo",
}: {
  options: string[];
  value: string | null;
  onChange: (v: string | null) => void;
  label: string;
  placeholder?: string;
}) {
  const isCustom = !!value && !options.some((o) => o.toLowerCase() === value.toLowerCase());
  const [other, setOther] = useState(isCustom);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
        {options
          .filter((o) => o !== "Otro")
          .map((o) => (
            <ChipButton
              key={o}
              active={!other && value?.toLowerCase() === o.toLowerCase()}
              onClick={() => {
                setOther(false);
                onChange(value?.toLowerCase() === o.toLowerCase() && !other ? null : o);
              }}
            >
              {o}
            </ChipButton>
          ))}
        <ChipButton
          active={other}
          onClick={() => {
            setOther((v) => !v);
            onChange(null);
          }}
          className={cn(!other && "border-dashed")}
        >
          <Plus className="mr-1 size-3.5" strokeWidth={1.5} /> Otro
        </ChipButton>
      </div>
      {other && (
        <Input
          autoFocus
          maxLength={30}
          placeholder={placeholder}
          aria-label={`${label}: otro`}
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value || null)}
          className={inputClass}
        />
      )}
    </div>
  );
}
