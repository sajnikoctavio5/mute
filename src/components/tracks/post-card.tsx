"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, MessageSquare, Music2 } from "lucide-react";

import { kindIcon } from "@/components/mute/studio-icons";
import { Tag } from "@/components/mute/tag";
import { formatNumber, timeAgo } from "@/lib/format";
import type { Post } from "@/lib/types";
import { cn } from "@/lib/utils";

export const kindLabel: Record<Post["kind"], string> = {
  cantante: "Busco cantante",
  beat: "Busco beat",
  colab: "Colaboración",
  otro: "Posteo",
};

/** Posteo del tablón (en el feed y en /tablon). Toda la tarjeta lleva al detalle con las respuestas. */
export function PostCard({ post, index = 0 }: { post: Post; index?: number }) {
  const replies = post.replies?.[0]?.count;
  const KindIcon = kindIcon[post.kind];
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.4, delay: Math.min(index, 6) * 0.04, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        "group relative flex flex-col gap-3 rounded-md bg-card p-4 transition-colors hover:bg-elevated",
        post.closed && "opacity-70",
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <span className={cn("data flex items-center gap-2 text-[11px]", post.closed ? "text-muted-foreground" : "text-chip")}>
          <KindIcon className="size-3.5" />
          {kindLabel[post.kind]}
          {post.style && <span className="text-muted-foreground">· {post.style}</span>}
        </span>
        <span className="flex items-center gap-2">
          {post.closed && <Tag className="h-6 text-[11px]">Resuelto</Tag>}
          <span className="data text-[11px] text-muted-foreground">{timeAgo(post.created_at)}</span>
        </span>
      </div>
      <Link href={`/tablon/${post.id}`} className="after:absolute after:inset-0 after:rounded-lg">
        <p className="line-clamp-5 text-[15px] leading-relaxed break-words whitespace-pre-line text-foreground">{post.body}</p>
      </Link>
      {post.track && (
        <Link
          href={`/tema/${post.track.id}`}
          className="relative z-10 flex items-center gap-2 self-start rounded-sm border border-border px-2.5 py-1.5 text-[13px] text-chip hover:border-wave"
        >
          <Music2 className="size-3.5" strokeWidth={1.5} /> {post.track.title}
        </Link>
      )}
      <div className="flex items-center justify-between gap-3 pt-1">
        <div className="flex min-w-0 items-center gap-2">
          {post.author && (
            <Link
              href={`/u/${post.author.username}`}
              className="relative z-10 truncate text-sm text-muted-foreground hover:text-foreground"
            >
              @{post.author.username}
            </Link>
          )}
        </div>
        <span className="flex items-center gap-3 text-sm text-muted-foreground">
          {replies != null && (
            <span className="data flex items-center gap-1 text-xs">
              <MessageSquare className="size-3.5" strokeWidth={1.5} /> {formatNumber(replies)}
            </span>
          )}
          <span className={cn("flex items-center gap-1 font-semibold", post.closed ? "text-chip" : "text-primary")}>
            {post.closed ? "Ver" : "Postularme"} <ArrowUpRight className="size-4" strokeWidth={1.5} />
          </span>
        </span>
      </div>
    </motion.article>
  );
}
