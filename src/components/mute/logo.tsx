import { cn } from "@/lib/utils";

/** Logo: palabra MUTE + cuadradito naranja. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)} aria-label="MUTE">
      <span className="font-display-expanded text-xl leading-none font-black">MUTE</span>
      <span className="size-2.5 rounded-[2px] bg-primary" aria-hidden />
    </span>
  );
}
