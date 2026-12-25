"use client";

import { useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import CommentForm from "./CommentForm";
import { relativeTime } from "./actionStyles";
import type { FeedComment } from "@/lib/feed";

export default function CommentSection({
  postId,
  initialComments,
  initialHasMore,
}: {
  postId: string;
  initialComments: FeedComment[];
  initialHasMore: boolean;
}) {
  const { t, language } = useTranslation();
  const [comments, setComments] = useState(initialComments);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    try {
      const nextPage = page + 1;
      const res = await fetch(`/api/feed/posts/${postId}/comments?page=${nextPage}&limit=20`);
      if (!res.ok) return;
      const data = await res.json();
      setComments((prev) => [...prev, ...data.comments]);
      setHasMore(data.hasMore);
      setPage(nextPage);
    } finally {
      setLoadingMore(false);
    }
  };

  const handlePosted = (comment: FeedComment) => {
    setComments((prev) => [...prev, comment]);
  };

  return (
    <section aria-labelledby="feed-comments-title" className="border-t border-[color:var(--site-line)] pt-8">
      <h2 id="feed-comments-title" className="site-title site-title--sm mb-6">
        {t("feed.commentsTitle")} ({comments.length})
      </h2>

      {comments.length === 0 ? (
        <p className="site-prose">{t("feed.noComments")}</p>
      ) : (
        <ul className="ml-1 flex flex-col gap-6 border-l border-[color:var(--site-line)] pl-5">
          {comments.map((comment) => (
            <li key={comment.id} className="min-w-0">
              <div className="mb-1 flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="min-w-0 truncate font-semibold text-[color:var(--text-color)]">
                  {comment.author_name}
                </span>
                <time
                  dateTime={comment.created_at}
                  className="font-mono-label text-xs text-[color:var(--site-ink-faint)]"
                >
                  {relativeTime(comment.created_at, language === "en" ? "en" : "es")}
                </time>
              </div>
              <p className="site-prose whitespace-pre-wrap break-words">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <div className="mt-6">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            className="site-btn site-btn--ghost"
          >
            {loadingMore ? t("feed.loadingMore") : t("feed.loadMore")}
          </button>
        </div>
      )}

      <CommentForm postId={postId} onPosted={handlePosted} />
    </section>
  );
}
