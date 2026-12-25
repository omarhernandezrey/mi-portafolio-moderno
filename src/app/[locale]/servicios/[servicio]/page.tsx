import React from 'react';
import { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { serviciosProgramaticos } from '@/data/servicios';
import { ciudades, CIUDADES_INDEXABLES } from '@/data/ciudades';
import WhatsAppCTA from '@/components/whatsapp/WhatsAppCTA';
import { ArrowRight, Check, ChevronRight } from 'lucide-react';
import Footer from '@/components/shared/Footer';
import PricingReviewedNote from '@/components/shared/PricingReviewedNote';
import JsonLd from '@/components/seo/JsonLd';
import PageHeader from '@/components/shared/PageHeader';
import SectionHeading from '@/components/shared/SectionHeading';
import CiudadesLista from '@/components/servicios/CiudadesLista';
import ScrollReveal from '@/components/shared/ScrollReveal';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';
import { buildMetadata, withBrand, SITE_URL as BASE_URL } from '@/lib/seo';

interface Props {
  params: Promise<{ locale: string; servicio: string }>;
}

// Convierte los textos plantilla "{ciudad}" en versión genérica del servicio
function generico(texto: string): string {
  return texto
    .replace(/\s+en\s+\{ciudad\}/g, '')
    .replace(/\{ciudad\}/g, 'Colombia')
    .replace(/\{country\}/g, 'Colombia y USA');
}

function genericoEn(texto: string): string {
  return texto
    .replace(/\s+in\s+\{city\}/g, '')
    .replace(/\{city\}/g, 'Colombia')
    .replace(/\{country\}/g, 'Colombia and the US');
}

export async function generateStaticParams() {
  const paths = [];
  for (const locale of ['es', 'en']) {
    for (const servicio of serviciosProgramaticos) {
      paths.push({ locale, servicio: servicio.id });
    }
  }
  return paths;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, servicio: servicioId } = await params;
  const servicio = serviciosProgramaticos.find((s) => s.id === servicioId);
  if (!servicio) return {};

  const isEn = locale === 'en';

  if (isEn && servicio.h1En) {
    const h1 = genericoEn(servicio.h1En);
    return buildMetadata({
      title: withBrand(h1),
      description: genericoEn(servicio.descriptionEn ?? servicio.description),
      path: `/servicios/${servicio.id}`,
      locale: 'en',
      ogSubtitle: (servicio.priceRangeUsd ?? servicio.priceRange).split('(')[0].trim(),
      keywords: (servicio.keywordsEn ?? servicio.keywords).map((k) => genericoEn(k)),
    });
  }

  const h1 = generico(servicio.h1);
  return buildMetadata({
    title: withBrand(h1),
    description: generico(servicio.description),
    path: `/servicios/${servicio.id}`,
    locale: 'es',
    ogSubtitle: servicio.priceRange.split('(')[0].trim(),
    keywords: servicio.keywords.map((k) => generico(k)),
  });
}

export default async function ServicioPilarPage({ params }: Props) {
  const { locale, servicio: servicioId } = await params;
  const servicio = serviciosProgramaticos.find((s) => s.id === servicioId);
  if (!servicio) notFound();

  const isEn = locale === 'en' && !!servicio.h1En;

  const h1 = isEn ? genericoEn(servicio.h1En!) : generico(servicio.h1);
  const h2 = isEn ? genericoEn(servicio.h2En ?? servicio.h2) : generico(servicio.h2);
  const description = isEn ? genericoEn(servicio.descriptionEn ?? servicio.description) : generico(servicio.description);
  const faqs = isEn
    ? (servicio.faqsEn ?? servicio.faqs).map((f) => ({ q: genericoEn(f.q), a: f.a }))
    : servicio.faqs.map((f) => ({ q: generico(f.q), a: f.a }));
  const benefits = isEn ? servicio.benefitsEn ?? servicio.benefits : servicio.benefits;
  const process = isEn ? servicio.processEn ?? servicio.process : servicio.process;
  const priceRange = isEn ? servicio.priceRangeUsd ?? servicio.priceRange : servicio.priceRange;
  const deliveryTime = isEn ? servicio.deliveryTimeEn ?? servicio.deliveryTime : servicio.deliveryTime;
  const serviceName = isEn ? servicio.nameEn ?? servicio.name : servicio.name;

  const ciudadesConPagina = ciudades.filter((c) =>
    (CIUDADES_INDEXABLES as readonly string[]).includes(c.id)
  );
  const base = isEn ? `${BASE_URL}/en` : BASE_URL;
  const url = `${base}/servicios/${servicio.id}`;

  const serviceSchema = {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': url,
    name: serviceName,
    url,
    description,
    serviceType: serviceName,
    provider: { '@type': 'Person', '@id': `${BASE_URL}/#person` },
    areaServed: ['CO', 'US', 'MX', 'AR', 'CL', 'PE'],
    offers: {
      '@type': 'Offer',
      priceCurrency: isEn ? 'USD' : 'COP',
      priceRange,
    },
    inLanguage: isEn ? 'en' : 'es',
  };

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: isEn ? 'Home' : 'Inicio', item: base },
      { '@type': 'ListItem', position: 2, name: isEn ? 'Services' : 'Servicios', item: `${base}/servicios` },
      { '@type': 'ListItem', position: 3, name: serviceName, item: url },
    ],
  };

  const chatMsg = isEn
    ? `Hi Omar, I'm reaching out from your ${serviceName} page. I'd like to learn more about this service.`
    : `Hola Omar, vengo de la página de ${servicio.name}. Me gustaría saber más sobre este servicio.`;

  const otrosServicios = serviciosProgramaticos.filter((s) => s.id !== servicio.id).slice(0, 6);

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-text-main flex flex-col selection:bg-primary/30">
        <JsonLd data={serviceSchema} />
        <JsonLd data={faqSchema} />
        <JsonLd data={breadcrumbSchema} />

        <PageHeader
          kicker={isEn ? 'Colombia & Remote USA · LATAM' : 'Colombia & Remoto USA · LATAM'}
          title={h1}
          before={
            <nav aria-label={isEn ? 'Breadcrumb' : 'Migas de pan'} className="mb-4">
              <ol className="flex flex-wrap items-center gap-x-1 text-sm text-[color:var(--site-ink-soft)]">
                <li>
                  <Link href="/" className="inline-flex min-h-11 min-w-11 items-center text-[color:var(--site-ink-soft)] underline decoration-[color:var(--site-line-strong)] underline-offset-4 hover:decoration-[color:var(--primary-color)]">
                    {isEn ? 'Home' : 'Inicio'}
                  </Link>
                </li>
                <li aria-hidden="true"><ChevronRight size={14} /></li>
                <li>
                  <Link href="/servicios" className="inline-flex min-h-11 min-w-11 items-center text-[color:var(--site-ink-soft)] underline decoration-[color:var(--site-line-strong)] underline-offset-4 hover:decoration-[color:var(--primary-color)]">
                    {isEn ? 'Services' : 'Servicios'}
                  </Link>
                </li>
                <li aria-hidden="true"><ChevronRight size={14} /></li>
                <li aria-current="page" className="text-text-main">{serviceName}</li>
              </ol>
            </nav>
          }
        >
          <h2 className="w-full max-w-[60ch] font-display text-xl leading-snug tracking-tight text-text-main md:text-2xl">
            {h2}
          </h2>
          <p className="site-lead mb-3 w-full">{description}</p>

          <WhatsAppCTA message={chatMsg} className="site-btn site-btn--primary site-btn--lg w-full sm:w-auto">
            {isEn ? 'Quote my project' : 'Cotizar mi proyecto'}
            <ArrowRight size={16} aria-hidden="true" />
          </WhatsAppCTA>

          <dl className="site-spec mt-8 w-full max-w-xl border-b border-[color:var(--site-line)]">
            <div>
              <dt>{isEn ? 'Investment' : 'Inversión'}</dt>
              <dd>{priceRange}</dd>
            </div>
            <div>
              <dt>{isEn ? 'Delivery Time' : 'Tiempo de Entrega'}</dt>
              <dd>{deliveryTime}</dd>
            </div>
          </dl>
        </PageHeader>

        {/* Qué incluye */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Benefits' : 'Ventajas'}
                title={isEn ? `Why choose my ${serviceName} service` : `Por qué elegir mi servicio de ${serviceName}`}
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <ul className="grid gap-x-[var(--grid-gutter)] md:grid-cols-2">
                {benefits.map((benefit) => (
                  <li key={benefit} className="flex items-start gap-3 border-t border-[color:var(--site-line)] py-4">
                    <Check size={18} aria-hidden="true" className="mt-0.5 shrink-0 text-[color:var(--site-accent-ink)]" />
                    <span className="max-w-[60ch] text-base leading-relaxed text-[color:var(--site-ink-soft)]">{benefit}</span>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </section>

        {/* Proceso */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Process' : 'Proceso'}
                title={isEn ? 'How I work' : 'Cómo trabajamos'}
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <ol className="grid gap-x-[var(--grid-gutter)] md:grid-cols-2 lg:grid-cols-4">
                {process.map((step, idx) => {
                  const [title, desc] = step.split(': ');
                  return (
                    <li key={step} className="border-t border-[color:var(--site-line)] py-5">
                      <p className="font-mono text-xs font-semibold tabular-nums text-[color:var(--site-accent-ink)]">
                        {String(idx + 1).padStart(2, '0')}
                      </p>
                      <h3 className="mt-3 font-display text-xl leading-tight tracking-tight text-text-main">{title}</h3>
                      <p className="mt-2 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">{desc}</p>
                    </li>
                  );
                })}
              </ol>
            </ScrollReveal>
          </div>
        </section>

        {/* Preguntas frecuentes */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                title={isEn ? `Frequently asked questions about ${serviceName}` : `Preguntas frecuentes sobre ${serviceName}`}
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <div className="max-w-3xl border-b border-[color:var(--site-line)]">
                {faqs.map((faq) => (
                  <div key={faq.q} className="border-t border-[color:var(--site-line)] py-6">
                    <h3 className="font-display text-xl leading-snug tracking-tight text-text-main">{faq.q}</h3>
                    <p className="site-prose mt-3 text-[0.9375rem]">{faq.a}</p>
                  </div>
                ))}
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* Ciudades */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Coverage' : 'Cobertura'}
                title={isEn ? `${serviceName} by city` : `${servicio.name} por ciudad`}
                lead={
                  isEn
                    ? '100% remote work for all of Colombia, the US, and LATAM. Local info for these cities:'
                    : 'Trabajo 100% remoto para toda Colombia, USA y LATAM. Información local para estas ciudades:'
                }
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <CiudadesLista
                ciudades={ciudadesConPagina}
                servicioId={servicio.id}
                etiqueta={isEn ? 'Cities with a local page' : 'Ciudades con página propia'}
              />
            </ScrollReveal>
          </div>
        </section>

        {/* Otros servicios */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Catalog' : 'Catálogo'}
                title={isEn ? 'Other Services' : 'Otros servicios'}
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <ul className="border-b border-[color:var(--site-line)]">
                {otrosServicios.map((s) => (
                  <li key={s.id} className="border-t border-[color:var(--site-line)]">
                    <Link
                      href={`/servicios/${s.id}`}
                      className="group flex min-h-14 flex-col justify-center gap-1 py-3 md:flex-row md:items-center md:justify-between md:gap-4"
                    >
                      <span className="font-display text-lg leading-tight text-text-main underline decoration-transparent decoration-1 underline-offset-4 transition-colors duration-base group-hover:decoration-[color:var(--primary-color)] md:text-xl">
                        {isEn ? s.nameEn ?? s.name : s.name}
                      </span>
                      <span className="flex shrink-0 items-center gap-3 text-sm tabular-nums text-[color:var(--site-ink-soft)]">
                        {(isEn ? s.priceRangeUsd ?? s.priceRange : s.priceRange).split('(')[0].trim()}
                        <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href="/servicios" className="site-link mt-6 inline-flex min-h-11 items-center">
                {isEn ? 'View all services' : 'Ver todos los servicios'}
              </Link>
            </ScrollReveal>
          </div>
        </section>

        <PricingReviewedNote isEn={isEn} />
        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
