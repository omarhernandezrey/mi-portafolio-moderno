"use client";

import { useId, useRef, useState } from "react";
import { useTranslation } from "@/hooks/useTranslation";
import { track } from "@vercel/analytics";
import { useNotyf } from "@/components/ui/NotyfProvider";
import { buildWhatsAppUrl } from "@/config/whatsapp";
import ScrollReveal from "@/components/shared/ScrollReveal";
import SectionHeading from "@/components/shared/SectionHeading";
import { valoresPresupuestoCop, valoresPresupuestoUsd } from "@/data/precios";

// Bandas de presupuesto por mercado — ver src/data/pricing-sources.ts.
// El valor lleva el prefijo de moneda ("cop:"/"usd:") para que el lead
// nunca quede ambiguo sobre a qué escala pertenece el número.
// Los tramos salen de src/data/precios.ts (TRAMOS_PRESUPUESTO_COP y
// TRAMOS_PRESUPUESTO_USD); sus etiquetas visibles están en
// src/locales/{es,en}/common.json.
const TRAMOS_COP = valoresPresupuestoCop();
const TRAMOS_USD = valoresPresupuestoUsd();
const BUDGET_TIERS = TRAMOS_COP.map((cop, i) => ({ cop, usd: TRAMOS_USD[i] }));

export default function ContactForm() {
  const form = useRef<HTMLFormElement>(null);
  const uid = useId();
  const [isSending, setIsSending] = useState(false);
  const { t, language } = useTranslation();
  const isEn = language === "en";
  const currency = isEn ? "usd" : "cop";
  const notyf = useNotyf();

  const serviceOptions = [
    { value: "", label: t("contact.form.servicePlaceholder") },
    {
      value: "landing-page",
      label: t("contact.form.serviceOptions.landingPage"),
    },
    { value: "sitio-web", label: t("contact.form.serviceOptions.fullWebsite") },
    { value: "e-commerce", label: t("contact.form.serviceOptions.ecommerce") },
    { value: "app-web", label: t("contact.form.serviceOptions.webApp") },
    { value: "seo", label: t("contact.form.serviceOptions.seo") },
    {
      value: "automatizacion",
      label: t("contact.form.serviceOptions.automation"),
    },
    { value: "otro", label: t("contact.form.serviceOptions.other") },
  ];

  const budgetOptions = [
    { value: "", label: t("contact.form.budgetPlaceholder") },
    {
      value: BUDGET_TIERS[0][currency],
      label: t("contact.form.budgetOptions.tier1"),
    },
    {
      value: BUDGET_TIERS[1][currency],
      label: t("contact.form.budgetOptions.tier2"),
    },
    {
      value: BUDGET_TIERS[2][currency],
      label: t("contact.form.budgetOptions.tier3"),
    },
    {
      value: BUDGET_TIERS[3][currency],
      label: t("contact.form.budgetOptions.tier4"),
    },
  ];

  const timelineOptions = [
    { value: "", label: t("contact.form.timelinePlaceholder") },
    { value: "urgent", label: t("contact.form.timelineOptions.urgent") },
    { value: "month", label: t("contact.form.timelineOptions.month") },
    { value: "2-3months", label: t("contact.form.timelineOptions.quarter") },
    { value: "flexible", label: t("contact.form.timelineOptions.flexible") },
  ];
  const [selectedService, setSelectedService] = useState("");
  const [selectedBudget, setSelectedBudget] = useState("");
  const [selectedTimeline, setSelectedTimeline] = useState("");

  const sendEmail = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSending(true);

    try {
      const formData = new FormData(form.current!);
      const response = await fetch("/api/contact/bridge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("user_name"),
          email: formData.get("user_email"),
          message: formData.get("message"),
          service: selectedService,
          budget: selectedBudget,
          timeline: selectedTimeline,
        }),
      });

      if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(errData.error || "Error del servidor");
      }

      notyf.success(t("contact.form.success"));
      track("contact_form_submitted");
      form.current?.reset();
      setSelectedService("");
      setSelectedBudget("");
      setSelectedTimeline("");
    } catch (error) {
      console.error("Error al enviar:", error);
      const msg =
        error instanceof Error ? error.message : t("contact.form.error");
      notyf.error(msg);
    } finally {
      setIsSending(false);
    }
  };

  const campo = (nombre: string) => `${uid}-${nombre}`;

  const Chevron = (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[color:var(--site-ink-soft)]"
    >
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );

  return (
    <section id="contact" className="site-section site-section--rule">
      <div className="site-wrap grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)]">
        <ScrollReveal y={24} className="lg:col-span-5">
          <SectionHeading
            kicker={t("contact.badge")}
            title={t("contact.title")}
            lead={t("contact.description")}
            className="!mb-6"
          />
          <p className="max-w-[34ch] text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
            {t("contact.form.trust")}
          </p>
        </ScrollReveal>

        <ScrollReveal y={24} delay={0.08} className="lg:col-span-7">
          <div className="site-card p-5 sm:p-8">
            <form
              ref={form}
              onSubmit={sendEmail}
              aria-busy={isSending}
              className="grid grid-cols-1 gap-5 sm:grid-cols-2"
            >
              <div>
                <label htmlFor={campo("name")} className="site-label">
                  {t("contact.form.name")}
                </label>
                <input
                  id={campo("name")}
                  type="text"
                  name="user_name"
                  autoComplete="name"
                  className="site-field"
                  required
                />
              </div>
              <div>
                <label htmlFor={campo("email")} className="site-label">
                  {t("contact.form.email")}
                </label>
                <input
                  id={campo("email")}
                  type="email"
                  name="user_email"
                  autoComplete="email"
                  className="site-field"
                  required
                />
              </div>
              <div>
                <label htmlFor={campo("service")} className="site-label">
                  {t("contact.form.servicePlaceholder")}
                </label>
                <div className="relative">
                  <select
                    id={campo("service")}
                    name="service"
                    value={selectedService}
                    onChange={(e) => setSelectedService(e.target.value)}
                    className="site-field appearance-none pr-10"
                  >
                    {serviceOptions.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-background text-text-main"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {Chevron}
                </div>
              </div>
              <div>
                <label htmlFor={campo("budget")} className="site-label">
                  {t("contact.form.budgetPlaceholder")}
                </label>
                <div className="relative">
                  <select
                    id={campo("budget")}
                    name="budget"
                    value={selectedBudget}
                    onChange={(e) => setSelectedBudget(e.target.value)}
                    className="site-field appearance-none pr-10"
                  >
                    {budgetOptions.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-background text-text-main"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {Chevron}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor={campo("timeline")} className="site-label">
                  {t("contact.form.timelinePlaceholder")}
                </label>
                <div className="relative">
                  <select
                    id={campo("timeline")}
                    name="timeline"
                    value={selectedTimeline}
                    onChange={(e) => setSelectedTimeline(e.target.value)}
                    className="site-field appearance-none pr-10"
                  >
                    {timelineOptions.map((opt) => (
                      <option
                        key={opt.value}
                        value={opt.value}
                        className="bg-background text-text-main"
                      >
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {Chevron}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor={campo("message")} className="site-label">
                  {t("contact.form.message")}
                </label>
                <textarea
                  id={campo("message")}
                  name="message"
                  rows={5}
                  className="site-field resize-y"
                  required
                />
              </div>

              <div className="flex items-center gap-3 sm:col-span-2">
                <button
                  type="submit"
                  disabled={isSending}
                  className="site-btn site-btn--primary site-btn--lg flex-1 sm:min-w-[14rem] sm:flex-none"
                >
                  {isSending ? (
                    <>
                      <span
                        className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent"
                        aria-hidden="true"
                      />
                      {t("contact.form.sending")}
                    </>
                  ) : (
                    <>
                      {t("contact.form.send")}
                      <span aria-hidden="true">→</span>
                    </>
                  )}
                </button>

                {/* Alternativa WhatsApp: solo el icono lleva el verde oficial */}
                <a
                  href={buildWhatsAppUrl(t("contact.form.whatsappMessage"))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="site-btn site-btn--ghost site-btn--lg shrink-0 !px-3.5"
                  aria-label={t("contact.form.whatsappDirect")}
                  title={t("contact.form.whatsappDirect")}
                >
                  <span className="text-whatsapp">
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                    </svg>
                  </span>
                </a>
              </div>

              <p role="status" aria-live="polite" className="sr-only">
                {isSending ? t("contact.form.sending") : ""}
              </p>
            </form>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
