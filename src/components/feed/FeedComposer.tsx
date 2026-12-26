"use client";

import { useRef, useState } from "react";
import { Image as ImageIcon, Link2, Send, X } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import type { FeedPost } from "@/lib/feed";

const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_DATA_URL_LENGTH = 600_000;
const MAX_IMAGES = 6;

async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);

  try {
    let scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    let quality = 0.82;

    for (let attempt = 0; attempt < 6; attempt++) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));

      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas no disponible");

      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/webp", quality);

      if (dataUrl.length <= MAX_DATA_URL_LENGTH) return dataUrl;

      if (attempt % 2 === 0) {
        quality = Math.max(0.55, quality - 0.12);
      } else {
        scale *= 0.85;
      }
    }

    throw new Error("La imagen sigue siendo demasiado grande");
  } finally {
    bitmap.close();
  }
}

export default function FeedComposer({
  onPosted,
}: {
  onPosted?: (post: FeedPost) => void;
}) {
  const { t, language } = useTranslation();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [body, setBody] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [showLink, setShowLink] = useState(false);
  const [imageDataUrls, setImageDataUrls] = useState<string[]>([]);
  const [imageError, setImageError] = useState("");
  const [isProcessingImages, setIsProcessingImages] = useState(false);
  const [website, setWebsite] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error" | "rateLimited">("idle");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(
      0,
      MAX_IMAGES - imageDataUrls.length
    );
    e.target.value = "";

    if (files.length === 0) return;

    setImageError("");
    setIsProcessingImages(true);

    try {
      for (const file of files) {
        if (!file.type.startsWith("image/") || file.size > MAX_IMAGE_BYTES) {
          setImageError(
            "Alguna imagen no es válida o supera el límite de 12 MB."
          );
          continue;
        }

        try {
          const dataUrl = await compressImage(file);
          setImageDataUrls((prev) =>
            [...prev, dataUrl].slice(0, MAX_IMAGES)
          );
        } catch {
          setImageError("No se pudo procesar una de las imágenes.");
        }
      }
    } finally {
      setIsProcessingImages(false);
    }
  };

  const removeImage = (index: number) => {
    setImageDataUrls((prev) => prev.filter((_, i) => i !== index));
  };

  const resetForm = () => {
    setName("");
    setEmail("");
    setBody("");
    setLinkUrl("");
    setShowLink(false);
    setImageDataUrls([]);
    setImageError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !body.trim() || status === "submitting" || isProcessingImages) return;

    setStatus("submitting");
    try {
      const res = await fetch("/api/feed/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          author_name: name.trim(),
          author_email: email.trim(),
          lang: language === "en" ? "en" : "es",
          body: body.trim(),
          link_url: linkUrl.trim() || undefined,
          image_data_urls: imageDataUrls.length ? imageDataUrls : undefined,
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
      setStatus("success");
      resetForm();
      if (onPosted && data.id) {
        onPosted({
          id: data.id,
          author_role: "visitor",
          author_name: name.trim(),
          lang: language === "en" ? "en" : "es",
          category: "general",
          title: null,
          body: body.trim(),
          image_urls: imageDataUrls,
          link_url: linkUrl.trim() || null,
          pinned: false,
          likes_count: 0,
          reaction_counts: {},
          comments_count: 0,
          created_at: new Date().toISOString(),
        });
      }
      setTimeout(() => setStatus("idle"), 4000);
    } catch {
      setStatus("error");
    }
  };

  const limitImages = imageDataUrls.length >= MAX_IMAGES;
  const submitDisabled =
    status === "submitting" || isProcessingImages || !name.trim() || !email.trim() || !body.trim();

  return (
    <form
      onSubmit={handleSubmit}
      aria-busy={status === "submitting"}
      className="site-card relative mb-4 p-5 sm:p-6"
    >
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="feed-composer-name" className="site-label">
            {t("feed.namePlaceholder")}
          </label>
          <input
            id="feed-composer-name"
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
          <label htmlFor="feed-composer-email" className="site-label">
            {t("feed.emailPlaceholder")}
          </label>
          <input
            id="feed-composer-email"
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
        <label htmlFor="feed-composer-body" className="site-label">
          {t("feed.composerPlaceholder")}
        </label>
        <textarea
          id="feed-composer-body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          minLength={1}
          maxLength={5000}
          rows={4}
          className="site-field resize-y text-base"
        />
      </div>

      {showLink && (
        <div className="mb-4">
          <label htmlFor="feed-composer-link" className="site-label">
            {t("feed.linkPlaceholder")}
          </label>
          <input
            id="feed-composer-link"
            type="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            maxLength={500}
            className="site-field text-base"
          />
        </div>
      )}

      {imageDataUrls.length > 0 && (
        <ul className="mb-4 flex flex-wrap gap-3">
          {imageDataUrls.map((src, i) => (
            <li key={i} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={src}
                alt=""
                className="h-28 w-28 rounded-card border border-[color:var(--site-line)] object-cover"
              />
              <button
                type="button"
                onClick={() => removeImage(i)}
                aria-label={t("feed.removeImage")}
                className="absolute right-1 top-1 inline-flex h-11 w-11 items-center justify-center rounded-field border border-[color:var(--site-line-strong)] bg-card-bg text-[color:var(--text-color)]"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div role="alert" aria-live="assertive">
        {imageError && <p className="site-field-error mb-4">{imageError}</p>}
      </div>

      {/* Honeypot anti-spam: campo oculto, invisible para humanos */}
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

      <div className="flex flex-wrap items-center gap-2">
        {/* El campo va DENTRO del label: el foco cae en un campo de 1 px y solo
            así el botón puede pintar el anillo (`has-[:focus-visible]`). */}
        <label
          htmlFor="feed-composer-image"
          className={`site-btn site-btn--ghost relative has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary ${limitImages ? "cursor-not-allowed opacity-55" : ""}`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={handleImageChange}
            className="sr-only"
            id="feed-composer-image"
            disabled={limitImages}
          />
          <ImageIcon size={18} aria-hidden="true" />
          {t("feed.addImage")}
        </label>
        <button
          type="button"
          onClick={() => setShowLink((v) => !v)}
          aria-label={t("feed.linkPlaceholder")}
          aria-expanded={showLink}
          aria-controls={showLink ? "feed-composer-link" : undefined}
          title={t("feed.linkPlaceholder")}
          className={`site-btn site-btn--ghost w-11 !px-0 ${showLink ? "!border-[color:var(--site-accent-ink)]" : ""}`}
        >
          <Link2 size={18} aria-hidden="true" />
        </button>

        <button
          type="submit"
          disabled={submitDisabled}
          className="site-btn site-btn--primary ml-auto"
        >
          <Send size={16} aria-hidden="true" />
          {status === "submitting" ? t("feed.submitting") : t("feed.submit")}
        </button>
      </div>

      <div role="status" aria-live="polite">
        {status === "success" && (
          <p className="mt-4 text-sm font-medium text-[color:var(--text-color)]">{t("feed.postSuccess")}</p>
        )}
      </div>
      <div role="alert">
        {status === "error" && <p className="site-field-error mt-4">{t("feed.postError")}</p>}
        {status === "rateLimited" && <p className="site-field-error mt-4">{t("feed.rateLimited")}</p>}
      </div>
    </form>
  );
}
