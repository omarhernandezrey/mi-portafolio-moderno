"use client";

import { useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import FeedComposer from "./FeedComposer";
import FeedPostCard from "./FeedPostCard";
import type { FeedPost } from "@/lib/feed";

export default function FeedList({
  initialPosts,
  initialHasMore,
}: {
  initialPosts: FeedPost[];
  initialHasMore: boolean;
}) {
  const { t, language } = useTranslation();
  const [posts, setPosts] = useState(initialPosts);
  const [hasMore, setHasMore] = useState(initialHasMore);
  const [page, setPage] = useState(1);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);

  const handleLoadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);
    setLoadError(false);
    try {
      const nextPage = page + 1;
      const res = await fetch(`/api/feed/posts?page=${nextPage}&limit=10`);
      if (!res.ok) {
        setLoadError(true);
        return;
      }
      const data = await res.json();
      setPosts((prev) => [...prev, ...data.posts]);
      setHasMore(data.hasMore);
      setPage(nextPage);
    } catch {
      setLoadError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const handlePosted = (post: FeedPost) => {
    setPosts((prev) => [post, ...prev]);
  };

  return (
    <div>
      <FeedComposer onPosted={handlePosted} />

      {posts.length === 0 ? (
        <p className="site-prose border-t border-[color:var(--site-line)] py-10">{t("feed.noPosts")}</p>
      ) : (
        <div>
          {posts.map((post) => (
            <FeedPostCard key={post.id} post={post} />
          ))}
        </div>
      )}

      {loadError && (
        <p role="alert" className="site-field-error mt-4 text-sm">
          {language === "en"
            ? "Could not load more posts. Try again."
            : "No se pudieron cargar más publicaciones. Intenta de nuevo."}
        </p>
      )}

      {hasMore && (
        <div className="mt-6">
          <button
            type="button"
            onClick={handleLoadMore}
            disabled={loadingMore}
            aria-busy={loadingMore}
            className="site-btn site-btn--ghost"
          >
            {loadingMore ? t("feed.loadingMore") : t("feed.loadMore")}
          </button>
        </div>
      )}
    </div>
  );
}
