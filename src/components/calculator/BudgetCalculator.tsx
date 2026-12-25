"use client";

import React, { useEffect, useId, useRef, useState, useMemo } from 'react';
import { CALCULATOR_STEPS, calculateBudget, type Currency, type CalculatorOption } from '@/lib/calculator/pricing';
import { useTranslation } from '@/hooks/useTranslation';
import { ArrowLeft, Check, Download, Info, Loader2 } from 'lucide-react';
import { track } from '@vercel/analytics';
import PricingReviewedNote from '@/components/shared/PricingReviewedNote';
import PageHeader from '@/components/shared/PageHeader';
import SectionHeading from '@/components/shared/SectionHeading';
import ScrollReveal from '@/components/shared/ScrollReveal';
import Footer from '@/components/shared/Footer';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';

type Phase = 'options' | 'lead' | 'done';

export default function BudgetCalculator() {
  const { language } = useTranslation();
  const lang = (language || 'es') as 'es' | 'en';
  const uid = useId();
  // /calculadora cotiza en COP (mercado colombiano); /en/calculadora en USD
  // (mercado estadounidense). Nunca se mezclan ni una se deriva de la otra
  // — ver src/data/pricing-sources.ts.
  const currency: Currency = lang === 'es' ? 'cop' : 'usd';
  const currencyLabel = currency === 'cop' ? 'COP' : 'USD';
  const numberFormatter = useMemo(
    () => new Intl.NumberFormat(currency === 'cop' ? 'es-CO' : 'en-US'),
    [currency]
  );

  const [phase, setPhase] = useState<Phase>('options');
  const panelRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);

  // Al pasar de fase el contenido cambia de alto: se devuelve la vista al
  // inicio del panel para que no quede el pie en pantalla.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    panelRef.current?.scrollIntoView({ block: 'start' });
  }, [phase]);
  const [selections, setSelections] = useState<Record<string, string | string[]>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [visitorInfo, setVisitorInfo] = useState({ name: '', email: '', company: '' });

  // Etiqueta de la derecha de cada opción: precio base en la moneda
  // vigente, o el porcentaje/multiplicador (adimensional, no mezcla monedas).
  const getOptionBadge = (option: CalculatorOption): string | null => {
    if (option.impactType === 'base') {
      const amount = currency === 'cop' ? option.priceImpactCop : option.priceImpactUsd;
      return amount ? `$${numberFormatter.format(amount)}` : null;
    }
    if (option.impactType === 'addPercent') {
      return option.priceImpact ? `+${Math.round(option.priceImpact * 100)}%` : null;
    }
    if (option.impactType === 'multiplier') {
      return option.priceImpact && option.priceImpact > 1
        ? `+${Math.round((option.priceImpact - 1) * 100)}%`
        : null;
    }
    return null;
  };

  const currentBudget = useMemo(
    () => calculateBudget(selections, currency),
    [selections, currency]
  );

  const isSelectedOption = (stepId: string, optionId: string): boolean => {
    const value = selections[stepId];
    return Array.isArray(value) ? value.includes(optionId) : value === optionId;
  };

  const handleSelect = (stepId: string, optionId: string) => {
    if (stepId === 'features') {
      const current = (selections[stepId] as string[]) || [];
      const updated = current.includes(optionId)
        ? current.filter(id => id !== optionId)
        : [...current, optionId];
      setSelections({ ...selections, [stepId]: updated });
    } else {
      setSelections({ ...selections, [stepId]: optionId });
    }
  };

  // Mismo requisito de antes: cada grupo con al menos una opción elegida.
  const isComplete = CALCULATOR_STEPS.every(step => {
    const value = selections[step.id];
    return Array.isArray(value) ? value.length > 0 : Boolean(value);
  });

  // Desglose del resumen: solo reordena datos que ya están en el catálogo.
  const selectedOf = (stepId: string): CalculatorOption[] => {
    const step = CALCULATOR_STEPS.find(st => st.id === stepId);
    if (!step) return [];
    return step.options.filter(o => isSelectedOption(stepId, o.id));
  };
  const projectOption = selectedOf('project-type')[0];
  const featureOptions = selectedOf('features');
  const urgencyOption = selectedOf('urgency')[0];
  const featuresPercent = Math.round(
    featureOptions.reduce((sum, o) => sum + (o.priceImpact ?? 0), 0) * 100
  );
  const dash = '—';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError('');
    try {
      const response = await fetch('/api/calculator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          selections,
          visitorInfo,
          currency,
          language: lang
        })
      });

      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          data?.error ||
            (lang === 'es'
              ? 'No se pudo procesar tu solicitud. Intenta de nuevo.'
              : 'We could not process your request. Please try again.')
        );
      }

      setEmailSent(Boolean(data.emailSent));
      setPhase('done');
      track('lead_created', { source: 'calculator' });
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : lang === 'es'
            ? 'No se pudo procesar tu solicitud. Intenta de nuevo.'
            : 'We could not process your request. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const campo = (nombre: string) => `${uid}-${nombre}`;

  const stepCaption = lang === 'es' ? 'Paso obligatorio de calificación' : 'Mandatory qualification step';

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-text-main flex flex-col">
        <main className="flex-1 w-full min-w-0">
          <PageHeader
            kicker={lang === 'es' ? 'Estimador Financiero' : 'Financial Estimator'}
            title={lang === 'es' ? 'Calculadora de Presupuesto' : 'Budget Calculator'}
            lead={
              lang === 'es'
                ? 'Precisión algorítmica para determinar la inversión necesaria en tu próximo hito digital.'
                : 'Algorithmic precision to determine the necessary investment for your next digital milestone.'
            }
          />

          <section className="site-section site-section--rule">
            <div className="site-wrap grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)]">
              <div ref={panelRef} className="min-w-0 scroll-mt-24 lg:col-span-7 xl:col-span-8">
                {phase === 'options' && (
                  <div className="space-y-12">
                    {CALCULATOR_STEPS.map((step) => (
                      <ScrollReveal key={step.id} y={20}>
                        <fieldset className="m-0 min-w-0 border-0 p-0">
                          <legend className="site-title site-title--sm mb-1 p-0">{step.title[lang]}</legend>
                          <p className="mb-5 font-mono-label text-[0.75rem] text-[color:var(--site-ink-faint)]">
                            {stepCaption}
                          </p>
                          <div className="grid grid-cols-1 gap-3">
                            {step.options.map((option) => {
                              const isMulti = step.id === 'features';
                              const selected = isSelectedOption(step.id, option.id);
                              const badge = getOptionBadge(option);
                              return (
                                <label
                                  key={option.id}
                                  className={`relative flex min-h-[3.5rem] cursor-pointer items-start gap-4 rounded-field border p-4 transition-colors duration-base ease-out-expo has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-primary sm:px-5 ${
                                    selected
                                      ? 'border-primary bg-[color:var(--site-surface)]'
                                      : 'border-[color:var(--site-line)] hover:border-[color:var(--site-line-strong)]'
                                  }`}
                                >
                                  <input
                                    type={isMulti ? 'checkbox' : 'radio'}
                                    name={`${uid}-${step.id}`}
                                    value={option.id}
                                    checked={selected}
                                    onChange={() => handleSelect(step.id, option.id)}
                                    className="peer sr-only"
                                  />
                                  <span
                                    aria-hidden="true"
                                    className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center border-2 transition-colors duration-fast ${
                                      isMulti ? 'rounded-chip' : 'rounded-full'
                                    } ${
                                      selected
                                        ? 'border-primary bg-primary text-[color:var(--site-on-primary)]'
                                        : 'border-[color:var(--site-line-strong)]'
                                    }`}
                                  >
                                    {selected && <Check size={14} strokeWidth={3} />}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block text-[1rem] font-semibold leading-snug text-text-main">
                                      {option.label[lang]}
                                    </span>
                                    {option.description && (
                                      <span className="mt-1 block text-[0.875rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                                        {option.description[lang]}
                                      </span>
                                    )}
                                  </span>
                                  {badge && (
                                    <span className="shrink-0 pl-2 text-right text-[0.9375rem] font-bold tabular-nums text-[color:var(--site-accent-ink)]">
                                      {badge}
                                    </span>
                                  )}
                                </label>
                              );
                            })}
                          </div>
                        </fieldset>
                      </ScrollReveal>
                    ))}
                  </div>
                )}

                {phase === 'lead' && (
                  <div className="space-y-8">
                    <SectionHeading
                      size="sm"
                      kicker={lang === 'es' ? 'Última Fase: Exportación' : 'Final Phase: Export'}
                      title={lang === 'es' ? 'Recibe tu Propuesta Formal' : 'Receive your Formal Proposal'}
                      lead={
                        lang === 'es'
                          ? 'Integraremos los datos de tu auditoría en un documento ejecutivo de alta fidelidad.'
                          : 'We will integrate your audit data into a high-fidelity executive document.'
                      }
                    />
                    <form
                      onSubmit={handleSubmit}
                      aria-busy={isSubmitting}
                      className="site-card grid grid-cols-1 gap-5 p-5 sm:grid-cols-2 sm:p-8"
                    >
                      <div>
                        <label htmlFor={campo('name')} className="site-label">
                          {lang === 'es' ? 'Nombre Corporativo' : 'Corporate Name'}
                        </label>
                        <input
                          id={campo('name')}
                          required
                          type="text"
                          autoComplete="name"
                          value={visitorInfo.name}
                          onChange={(e) => setVisitorInfo({ ...visitorInfo, name: e.target.value })}
                          className="site-field"
                          placeholder="Omar Hernandez"
                        />
                      </div>
                      <div>
                        <label htmlFor={campo('email')} className="site-label">
                          {lang === 'es' ? 'Email de Negocio' : 'Business Email'}
                        </label>
                        <input
                          id={campo('email')}
                          required
                          type="email"
                          autoComplete="email"
                          value={visitorInfo.email}
                          onChange={(e) => setVisitorInfo({ ...visitorInfo, email: e.target.value })}
                          className="site-field"
                          placeholder="ejemplo@negocio.com"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor={campo('company')} className="site-label">
                          {lang === 'es' ? 'Organización / Proyecto' : 'Organization / Project'}
                        </label>
                        <input
                          id={campo('company')}
                          type="text"
                          autoComplete="organization"
                          value={visitorInfo.company}
                          onChange={(e) => setVisitorInfo({ ...visitorInfo, company: e.target.value })}
                          className="site-field"
                          placeholder="Mi Startup S.A.S"
                        />
                      </div>

                      <div className="space-y-4 sm:col-span-2">
                        <div aria-live="polite" role="status">
                          {submitError && <p className="site-field-error">{submitError}</p>}
                        </div>
                        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
                          <button
                            type="button"
                            onClick={() => setPhase('options')}
                            disabled={isSubmitting}
                            className="site-btn site-btn--ghost"
                          >
                            <ArrowLeft size={16} aria-hidden="true" />
                            {lang === 'es' ? 'Anterior' : 'Previous'}
                          </button>
                          <button
                            disabled={isSubmitting}
                            type="submit"
                            className="site-btn site-btn--primary site-btn--lg"
                          >
                            {isSubmitting ? (
                              <Loader2 className="animate-spin" size={18} aria-hidden="true" />
                            ) : (
                              <Download size={18} aria-hidden="true" />
                            )}
                            {lang === 'es' ? 'Procesar y Enviar Auditoría' : 'Process and Send Audit'}
                          </button>
                        </div>
                        <p className="font-mono-label text-[0.75rem] text-[color:var(--site-ink-faint)]">
                          {lang === 'es'
                            ? 'Protocolo de Procesamiento Seguro en la Nube Activado'
                            : 'Secure Cloud Processing Protocol Enabled'}
                        </p>
                      </div>
                    </form>
                  </div>
                )}

                {phase === 'done' && (
                  <div role="status" className="site-card space-y-6 p-6 sm:p-10">
                    <h2 className="site-title site-title--sm">
                      {lang === 'es' ? 'Estrategia Generada' : 'Strategy Generated'}
                    </h2>
                    <p className="site-prose max-w-[52ch]">
                      {emailSent
                        ? lang === 'es'
                          ? 'Hemos enviado tu propuesta técnica personalizada en formato PDF a tu correo.'
                          : 'We have sent your personalized technical proposal in PDF format to your email.'
                        : lang === 'es'
                          ? 'Hemos registrado tu propuesta técnica. Te contactaré por correo con el PDF.'
                          : 'We have registered your technical proposal. I will email you the PDF.'}
                    </p>
                    <button
                      type="button"
                      onClick={() => { window.location.href = lang === 'es' ? '/' : `/${lang}`; }}
                      className="site-btn site-btn--primary"
                    >
                      {lang === 'es' ? 'Volver al Centro de Mando' : 'Back to Control Center'}
                    </button>
                  </div>
                )}
              </div>

              {/* Resumen: estimación viva, desglose y CTA. */}
              <aside
                aria-label={lang === 'es' ? 'Presupuesto Base' : 'Estimated Base'}
                className="lg:col-span-5 lg:sticky lg:top-24 lg:self-start xl:col-span-4"
              >
                <div className="site-card p-5 sm:p-6">
                  <p className="font-mono-label text-[0.75rem] text-[color:var(--site-ink-faint)]">
                    {lang === 'es' ? 'Presupuesto Base' : 'Estimated Base'}
                  </p>
                  <p
                    aria-live="polite"
                    aria-atomic="true"
                    className="mt-2 flex flex-wrap items-baseline gap-x-2 font-sans text-[2.25rem] font-bold leading-none tracking-tight tabular-nums text-text-main sm:text-[2.75rem]"
                  >
                    <span>${numberFormatter.format(currentBudget)}</span>
                    <span className="text-[0.875rem] font-semibold tracking-normal text-[color:var(--site-ink-soft)]">
                      {currencyLabel}
                    </span>
                  </p>

                  <dl className="site-spec mt-6">
                    <div>
                      <dt>{lang === 'es' ? 'Proyecto' : 'Project'}</dt>
                      <dd>
                        {projectOption
                          ? `${projectOption.label[lang]} · ${getOptionBadge(projectOption) ?? ''}`
                          : dash}
                      </dd>
                    </div>
                    <div>
                      <dt>{lang === 'es' ? 'Funciones' : 'Features'}</dt>
                      <dd className="tabular-nums">
                        {featureOptions.length > 0
                          ? `${featureOptions.length} · +${featuresPercent}%`
                          : dash}
                      </dd>
                    </div>
                    <div>
                      <dt>{lang === 'es' ? 'Plazo' : 'Timeline'}</dt>
                      <dd>
                        {urgencyOption
                          ? `${urgencyOption.label[lang]}${getOptionBadge(urgencyOption) ? ` · ${getOptionBadge(urgencyOption)}` : ''}`
                          : dash}
                      </dd>
                    </div>
                  </dl>

                  {phase === 'options' && (
                    <button
                      type="button"
                      onClick={() => setPhase('lead')}
                      disabled={!isComplete}
                      className="site-btn site-btn--primary site-btn--lg mt-6 w-full"
                    >
                      {lang === 'es' ? 'Finalizar Auditoría' : 'Finalize Audit'}
                    </button>
                  )}
                </div>
              </aside>
            </div>
          </section>

          <section className="site-section site-section--rule site-section--tight">
            <div className="site-wrap space-y-4"><div className="max-w-[52rem] space-y-4">
              <p className="flex items-start gap-3 text-[0.875rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                <Info className="mt-0.5 shrink-0 text-[color:var(--site-accent-ink)]" size={18} aria-hidden="true" />
                <span>
                  {lang === 'es'
                    ? 'Esta estimación se deriva de parámetros de mercado estándar para arquitectura de software moderna (Next.js 15+, Supabase, AI Agents). El valor final se consolidará tras una sesión de descubrimiento técnico directa.'
                    : 'This estimate is derived from standard market parameters for modern software architecture (Next.js 15+, Supabase, AI Agents). The final value will be consolidated after a direct technical discovery session.'}
                </span>
              </p>
              <PricingReviewedNote isEn={lang === 'en'} />
            </div></div>
          </section>
        </main>

        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
