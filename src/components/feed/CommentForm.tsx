"use client";

import { useState } from "react";
import { Send } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { FeedComment } from "@/lib/feed";

export default function CommentForm({
  postId,
  onPosted,
}: {
  postId: string;
  onPosted: (comment: FeedComment) => void;
}) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "error" | "rateLimited">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !body.trim() || status === "submitting") return;

    setStatus("submitting");
    try {
      const res = await fetch(`/api/feed/posts/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author_name: name.trim(),
          author_email: email.trim(),
          body: body.trim(),
          website,
        }),
      });

      if (res.status === 429) {
        setStatus("rateLimited");
        return;
      }
      if (!res.ok) {
        setStatus("error");
        return;
      }

      const data = await res.json();
      onPosted({
        id: data.id,
        post_id: postId,
        author_name: name.trim(),
        body: body.trim(),
        created_at: new Date().toISOString(),
      });
      setBody("");
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  };

  const fieldId = (campo: string) => `comment-${postId}-${campo}`;

  return (
    <form onSubmit={handleSubmit} aria-busy={status === "submitting"} className="relative mt-8">
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor={fieldId("name")} className="site-label">
            {t("feed.namePlaceholder")}
          </label>
          <input
            id={fieldId("name")}
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
            autoComplete="name"
            className="site-field text-base"
          />
        </div>
        <div>
          <label htmlFor={fieldId("email")} className="site-label">
            {t("feed.emailPlaceholder")}
          </label>
          <input
            id={fieldId("email")}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            maxLength={254}
            autoComplete="email"
            className="site-field text-base"
          />
        </div>
      </div>

      <div className="mb-4">
        <label htmlFor={fieldId("body")} className="site-label">
          {t("feed.commentPlaceholder")}
        </label>
        <input
          id={fieldId("body")}
          type="text"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          maxLength={1000}
          className="site-field text-base"
        />
      </div>

      <input
        type="text"
        name="website"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="absolute w-px h-px -m-px p-0 overflow-hidden whitespace-nowrap border-0"
        style={{ clip: "rect(0,0,0,0)", clipPath: "inset(50%)" }}
        aria-hidden="true"
      />

      <button
        type="submit"
        disabled={status === "submitting" || !name.trim() || !email.trim() || !body.trim()}
        className="site-btn site-btn--primary"
      >
        <Send size={16} aria-hidden="true" />
        {t("feed.commentSubmit")}
      </button>

      <div role="alert">
        {status === "error" && <p className="site-field-error mt-3">{t("feed.commentError")}</p>}
        {status === "rateLimited" && <p className="site-field-error mt-3">{t("feed.rateLimited")}</p>}
      </div>
    </form>
  );
}
