// components/shared/NewsletterForm.tsx
"use client";
import React, { useId, useState } from "react";
import { useTranslation } from "../../hooks/useTranslation";

export default function NewsletterForm() {
  const { t } = useTranslation();
  const campoId = useId();
  const mensajeId = `${campoId}-estado`;
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<
    "idle" | "loading" | "success" | "error"
  >("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");

    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || t("newsletter.error"));
      }

      setStatus("success");
      setEmail("");
    } catch (error) {
      console.error(error);
      setStatus("error");
    }
  };

  return (
    <div>
      <h3 className="mb-4 font-display text-xl font-normal leading-snug text-text-main">
        {t("newsletter.title")}
      </h3>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <div>
          <label htmlFor={campoId} className="site-label">
            {t("newsletter.placeholder")}
          </label>
          <input
            id={campoId}
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="site-field"
            aria-invalid={status === "error" ? true : undefined}
            aria-describedby={mensajeId}
            required
          />
        </div>
        <button
          type="submit"
          disabled={status === "loading"}
          className="site-btn site-btn--primary w-full"
        >
          {status === "loading" ? t("newsletter.subscribing") : t("newsletter.subscribe")}
        </button>
      </form>
      <div id={mensajeId} role="status" aria-live="polite">
        {status === "success" && (
          <p className="mt-3 text-sm leading-relaxed text-text-main">
            {t("newsletter.success")}
          </p>
        )}
        {status === "error" && (
          <p className="site-field-error">{t("newsletter.error")}</p>
        )}
      </div>
    </div>
  );
}
