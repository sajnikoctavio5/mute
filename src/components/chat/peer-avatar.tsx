import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import type { ProfileLite } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Foto redonda de la otra persona del chat (o iniciales). */
export function PeerAvatar({ peer, className }: { peer: ProfileLite | null; className?: string }) {
  const name = peer?.display_name || peer?.username || "?";
  return (
    <Avatar className={cn("size-10 shrink-0 rounded-full border border-border", className)}>
      {peer?.avatar_url && <AvatarImage src={peer.avatar_url} alt="" className="rounded-full object-cover" />}
      <AvatarFallback className="rounded-full bg-elevated text-xs">{name.slice(0, 2).toUpperCase()}</AvatarFallback>
    </Avatar>
  );
}
