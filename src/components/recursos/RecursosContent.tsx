"use client";

import React, { useId, useState } from 'react';
import { CheckCircle, Loader2, ArrowRight } from 'lucide-react';
import { useLocale } from 'next-intl';
import { Link } from '@/i18n/navigation';
import ScrollReveal from '@/components/shared/ScrollReveal';
import Footer from '@/components/shared/Footer';
import { track } from '@vercel/analytics';
import PageHeader from '@/components/shared/PageHeader';
import SectionHeading from '@/components/shared/SectionHeading';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';

const magnetsEs = [
  {
    id: 'checklist',
    title: 'Checklist de Auditoría Técnica',
    description: 'Protocolo de 15 puntos críticos para auditar la calidad y seguridad de un desarrollo antes de la fase de despliegue.',
  },
  {
    id: 'guia-precios',
    title: 'Guía de Precios de Desarrollo Web 2026',
    description: 'Análisis detallado de los rangos de inversión en ingeniería de software para el mercado LATAM y Global.',
  },
  {
    id: 'plantilla-brief',
    title: 'Plantilla de Briefing de Proyecto',
    description: 'Documento de alta fidelidad para la definición estratégica de objetivos, KPIs y alcance técnico de proyectos digitales.',
  }
];

const magnetsEn = [
  {
    id: 'checklist',
    title: 'Technical Audit Checklist',
    description: '15 critical checkpoints to audit the quality and security of a build before the deployment phase.',
  },
  {
    id: 'guia-precios',
    title: 'Web Development Pricing Guide 2026',
    description: 'Detailed breakdown of software engineering investment ranges for the LATAM and global market.',
  },
  {
    id: 'plantilla-brief',
    title: 'Project Briefing Template',
    description: 'High-fidelity document for the strategic definition of objectives, KPIs, and technical scope of digital projects.',
  }
];

export default function RecursosContent() {
  const locale = useLocale();
  const isEn = locale === 'en';
  const magnets = isEn ? magnetsEn : magnetsEs;

  const uid = useId();
  const emailId = `${uid}-email`;
  const errorId = `${uid}-error`;
  const [email, setEmail] = useState('');
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleDownload = async (magnetId: string) => {
    if (!email || !email.includes('@')) {
      setError(isEn ? 'Please enter a valid business email' : 'Por favor, ingresa un email corporativo válido');
      return;
    }

    setError(null);
    setLoadingId(magnetId);

    try {
      const res = await fetch('/api/leadmagnet', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, magnetId }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || (isEn ? 'Error processing the request' : 'Error al procesar la solicitud'));
      }

      setSuccessId(magnetId);
      track('lead_magnet_downloaded', { resource: magnetId });
      setTimeout(() => setSuccessId(null), 8000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Protocol error during processing');
    } finally {
      setLoadingId(null);
    }
  };

  const successMagnet = magnets.find((m) => m.id === successId);

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-text-main flex flex-col">
        <main className="flex-1 w-full min-w-0">
          <PageHeader
            kicker={isEn ? 'Digital Assets & Intelligence' : 'Activos Digitales e Inteligencia'}
            title={isEn ? 'High-Fidelity Resources' : 'Recursos de Alta Fidelidad'}
            lead={
              isEn
                ? 'Executive tools and technical guides designed to optimize decision-making in the modern digital ecosystem.'
                : 'Herramientas ejecutivas y guías técnicas diseñadas para optimizar la toma de decisiones en el ecosistema digital moderno.'
            }
            meta={isEn ? `${magnets.length} resources` : `${magnets.length} recursos`}
          />

          <section className="site-section site-section--rule">
            <div className="site-wrap grid grid-cols-1 gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)]">
              {/* Verificación de acceso: un solo correo libera los tres recursos. */}
              <ScrollReveal y={24} className="lg:col-span-4">
                <div className="lg:sticky lg:top-24">
                  <SectionHeading
                    size="sm"
                    title={isEn ? 'Access Verification' : 'Verificación de Acceso'}
                    lead={
                      isEn
                        ? 'Email authorization is required to unlock the assets.'
                        : 'Se requiere autorización vía email para liberar los activos.'
                    }
                    className="!mb-6"
                  />
                  <div className="site-card p-5 sm:p-6">
                    <label htmlFor={emailId} className="site-label">
                      {isEn ? 'Email' : 'Correo electrónico'}
                    </label>
                    <input
                      id={emailId}
                      type="email"
                      name="email"
                      autoComplete="email"
                      inputMode="email"
                      placeholder={isEn ? 'Enter your business email...' : 'Introduzca su email de negocio...'}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errorId : undefined}
                      className="site-field"
                    />
                    <div aria-live="polite" role="status" className="min-h-[1.25rem]">
                      {error && (
                        <p id={errorId} className="site-field-error">
                          {error}
                        </p>
                      )}
                      {successMagnet && (
                        <p className="mt-2 text-[0.875rem] leading-snug text-[color:var(--site-ink-soft)]">
                          {isEn ? 'Access Granted' : 'Acceso Concedido'}: {successMagnet.title}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </ScrollReveal>

              {/* Los recursos, como lista con líneas finas. */}
              <ol className="lg:col-span-8 m-0 list-none p-0 border-b border-[color:var(--site-line)]">
                {magnets.map((magnet) => {
                  const isLoading = loadingId === magnet.id;
                  const isDone = successId === magnet.id;
                  return (
                    <li
                      key={magnet.id}
                      className="grid grid-cols-1 gap-5 border-t border-[color:var(--site-line)] py-7 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8"
                    >
                      <div className="space-y-2">
                        <p className="font-mono-label text-[0.75rem] text-[color:var(--site-ink-faint)]">PDF</p>
                        <h3 className="site-title site-title--sm">{magnet.title}</h3>
                        <p className="site-prose max-w-[52ch] text-[0.9375rem]">{magnet.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDownload(magnet.id)}
                        disabled={loadingId !== null || isDone}
                        aria-busy={isLoading}
                        className={`site-btn w-full sm:w-auto ${isDone ? 'site-btn--primary' : 'site-btn--ghost'}`}
                      >
                        {isLoading ? (
                          <Loader2 className="animate-spin" size={16} aria-hidden="true" />
                        ) : isDone ? (
                          <>
                            <CheckCircle size={16} aria-hidden="true" />
                            {isEn ? 'Access Granted' : 'Acceso Concedido'}
                          </>
                        ) : (
                          <>{isEn ? 'Download PDF' : 'Descargar PDF'}</>
                        )}
                        <span className="sr-only">{`: ${magnet.title}`}</span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </section>

          <section className="site-section site-section--rule">
            <div className="site-wrap grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)]">
              <ScrollReveal y={24} className="lg:col-span-8">
                <SectionHeading
                  title={isEn ? 'Calculate Your Budget' : 'Calcula tu Presupuesto'}
                  lead={
                    isEn
                      ? 'Consolidate your technical requirements and get an instant financial audit for your next deployment.'
                      : 'Consolide sus requerimientos técnicos y obtenga una auditoría financiera instantánea para su próximo despliegue.'
                  }
                />
              </ScrollReveal>
              <div className="lg:col-span-4 lg:flex lg:items-end lg:justify-end">
                <Link href="/calculadora" className="site-btn site-btn--primary site-btn--lg w-full sm:w-auto">
                  {isEn ? 'Audit Budget' : 'Auditar Presupuesto'}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </section>

          <section className="site-section site-section--rule site-section--tight">
            <div className="site-wrap">
              <ul className="m-0 flex list-none flex-wrap gap-x-10 gap-y-2 p-0 font-mono-label text-[0.75rem] text-[color:var(--site-ink-faint)]">
                <li>{isEn ? 'Secure Data Transmission' : 'Transmisión Segura de Datos'}</li>
                <li>{isEn ? 'Document Index 2026.04' : 'Índice de Documento 2026.04'}</li>
              </ul>
            </div>
          </section>
        </main>

        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
