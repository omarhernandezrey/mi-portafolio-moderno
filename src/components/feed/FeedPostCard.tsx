"use client";

import { useState } from "react";
import { BadgeCheck, MessageCircle } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { useTranslation } from "@/hooks/useTranslation";
import { SITE_URL } from "@/lib/seo";
import FeedBadge from "./FeedBadge";
import FeedImageGrid from "./FeedImageGrid";
import ReactionButton, { REACTIONS } from "./ReactionButton";
import ShareButton from "./ShareButton";
import { FEED_ACTION_CLASS, relativeTime } from "./actionStyles";
import type { FeedPost } from "@/lib/feed";

const MAX_CARD_CHARS = 280;

export default function FeedPostCard({
  post,
  variant = "card",
}: {
  post: FeedPost;
  variant?: "card" | "full";
}) {
  const { t, language } = useTranslation();
  const [likesCount, setLikesCount] = useState(post.likes_count);
  const isTruncated = variant === "card" && post.body.length > MAX_CARD_CHARS;
  const bodyText = isTruncated ? post.body.slice(0, MAX_CARD_CHARS).trimEnd() + "…" : post.body;
  const postUrl = `${SITE_URL}${post.lang === "en" ? "/en" : ""}/comunidad/${post.id}`;
  const topReactions = REACTIONS.filter((r) => (post.reaction_counts[r.type] ?? 0) > 0)
    .sort((a, b) => (post.reaction_counts[b.type] ?? 0) - (post.reaction_counts[a.type] ?? 0))
    .slice(0, 3);
  const commentLabel = t("feed.commentsTitle");

  return (
    <article
      className={`min-w-0 py-8 ${variant === "card" ? "border-t border-[color:var(--site-line)]" : ""}`}
    >
      <header className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="min-w-0 truncate font-semibold text-[color:var(--text-color)]">
            {post.author_name}
          </span>
          {post.author_role === "owner" && (
            <BadgeCheck
              size={16}
              role="img"
              className="shrink-0 text-[color:var(--site-accent-ink)]"
              aria-label={t("feed.verified")}
            />
          )}
        </div>
        <time
          dateTime={post.created_at}
          className="font-mono-label text-xs text-[color:var(--site-ink-faint)]"
        >
          {relativeTime(post.created_at, language === "en" ? "en" : "es")}
        </time>
        <FeedBadge tone="accent">
          <span className="shrink-0">{t(`feed.category.${post.category}`)}</span>
        </FeedBadge>
        {post.isNew && (
          <FeedBadge tone="primary">
            <span className="shrink-0">{t("feed.newBadge")}</span>
          </FeedBadge>
        )}
      </header>

      {variant === "full" ? (
        <h1 className="site-title site-title--sm mb-3 break-words">
          {post.title ?? bodyText.slice(0, 80)}
        </h1>
      ) : (
        post.title && (
          <h3 className="site-title site-title--sm mb-3 break-words">{post.title}</h3>
        )
      )}

      <p className="site-prose whitespace-pre-wrap break-words">{bodyText}</p>

      {isTruncated && (
        <Link
          href={`/comunidad/${post.id}`}
          className="site-link mt-2 inline-flex min-h-11 items-center text-sm"
        >
          {t("feed.readMore")}
        </Link>
      )}

      <FeedImageGrid images={post.image_urls} alt={post.title ?? bodyText.slice(0, 100)} />

      {post.link_url && (
        <a
          href={post.link_url}
          target="_blank"
          // Enlace aportado por un visitante: contenido de usuario, no se avala.
          rel={post.author_role === "visitor" ? "ugc nofollow noopener noreferrer" : "noopener noreferrer"}
          className="site-link my-1 flex min-h-11 max-w-full items-center text-sm"
        >
          {post.link_url}
        </a>
      )}

      {(likesCount > 0 || post.comments_count > 0) && (
        <div className="mt-3 flex items-center justify-between gap-2 font-mono-label text-xs text-[color:var(--site-ink-faint)]">
          {likesCount > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-1.5">
              <span className="inline-flex -space-x-1" aria-hidden="true">
                {topReactions.map(({ type, emoji }) => (
                  <span key={type} className="text-sm leading-none">
                    {emoji}
                  </span>
                ))}
              </span>
              {likesCount}
            </span>
          ) : (
            <span />
          )}
          {post.comments_count > 0 && (
            <span className="shrink-0">
              {post.comments_count} {commentLabel.toLowerCase()}
            </span>
          )}
        </div>
      )}

      <footer className="-mx-2.5 mt-2 flex flex-wrap items-center gap-0.5">
        <ReactionButton postId={post.id} onLikesCountChange={setLikesCount} />
        <Link href={`/comunidad/${post.id}`} title={commentLabel} className={FEED_ACTION_CLASS}>
          <MessageCircle size={18} aria-hidden="true" />
          <span>{commentLabel}</span>
        </Link>
        <ShareButton url={postUrl} title={post.title ?? post.body.slice(0, 60)} />
      </footer>
    </article>
  );
}
