"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";

import { Button } from "@/components/ui/button";

/** Vuelve a la pantalla anterior; si se entró directo por el link, va al inicio. */
export function BackButton({ label = "Volver" }: { label?: string }) {
  const router = useRouter();
  return (
    <Button onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))}>
      <ArrowLeft strokeWidth={1.5} /> {label}
    </Button>
  );
}
