"use client";

import React, { useState } from "react";
import { useLocale } from "next-intl";

export default function BlogNewsletterCTA() {
  const isEn = useLocale() === 'en';
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("loading");
    try {
      const res = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || (isEn ? "Error subscribing" : "Error al suscribirse"));
      }
      setStatus("success");
      setEmail("");
    } catch (error) {
      console.error(error);
      setStatus("error");
    }
  };

  return (
    <section className="site-card relative overflow-hidden p-6 text-center sm:p-10 lg:p-20">
      <div className="mx-auto max-w-2xl space-y-8">
        <div className="space-y-4">
          <p className="site-kicker">
            {isEn ? 'Editorial subscription' : 'Suscripción editorial'}
          </p>
          <h2 className="text-balance font-display text-4xl font-medium italic tracking-tight text-text-main md:text-5xl">
            {isEn ? (
              <>Get the next <span className="text-[color:var(--site-accent-ink)]">essay</span> in your inbox.</>
            ) : (
              <>Recibe el próximo <span className="text-[color:var(--site-accent-ink)]">ensayo</span> en tu correo.</>
            )}
          </h2>
          <p className="mx-auto max-w-lg text-base leading-relaxed text-[color:var(--site-ink-soft)] sm:text-lg">
            {isEn
              ? 'One note a month on web development, SEO, and digital business. Real prices, technical decisions, and zero filler.'
              : 'Una nota al mes sobre desarrollo web, SEO y negocio digital. Precios reales, decisiones técnicas y cero relleno.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="mx-auto max-w-md space-y-3 text-left">
          <label htmlFor="blog-newsletter-email" className="site-label">
            {isEn ? 'Email' : 'Correo electrónico'}
          </label>
          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              id="blog-newsletter-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={isEn ? 'you@company.com' : 'tu@email.com'}
              aria-invalid={status === 'error'}
              className="site-field text-base"
            />
            <button
              type="submit"
              disabled={status === 'loading'}
              className="site-btn site-btn--primary shrink-0"
            >
              {status === 'loading' ? (isEn ? 'Sending...' : 'Enviando...') : (isEn ? 'Subscribe' : 'Suscribirme')}
            </button>
          </div>
        </form>

        <div aria-live="polite" role="status" className="min-h-[1.5rem]">
          {status === 'success' && (
            <p className="text-sm font-semibold text-[color:var(--site-accent-ink)]">
              {isEn ? "You're in. Check your inbox to confirm." : 'Listo. Revisa tu correo para confirmar.'}
            </p>
          )}
          {status === 'error' && (
            <p className="site-field-error">
              {isEn ? "We couldn't subscribe you. Please try again." : 'No pudimos suscribirte. Inténtalo de nuevo.'}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
