"use client";

import { useState } from "react";
import { Share2, Check } from "lucide-react";
import { useTranslation } from "@/hooks/useTranslation";
import { FEED_ACTION_CLASS } from "./actionStyles";

export default function ShareButton({ url, title }: { url: string; title: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleShare = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        try {
          await navigator.share({ url, title });
          return;
        } catch {
          // Usuario canceló el share nativo o no está soportado — seguimos al fallback.
        }
      }
      try {
        await navigator.clipboard.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      } catch {
        // Clipboard bloqueado — no hay más fallback razonable, se ignora silenciosamente.
      }
    } finally {
      setBusy(false);
    }
  };

  const label = copied ? t("feed.linkCopied") : t("feed.share");

  return (
    <>
      <button
        type="button"
        onClick={handleShare}
        disabled={busy}
        data-active={copied}
        title={label}
        className={FEED_ACTION_CLASS}
      >
        {copied ? <Check size={18} aria-hidden="true" /> : <Share2 size={18} aria-hidden="true" />}
        <span>{label}</span>
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? label : ""}
      </span>
    </>
  );
}
