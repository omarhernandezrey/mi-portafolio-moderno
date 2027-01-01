import React from 'react';
import { CIFRAS, destacadosMas, respuestaMenosDe } from '@/data/cifras';
import { buildMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { Link } from '@/i18n/navigation';
import { ArrowRight } from 'lucide-react';
import Footer from '@/components/shared/Footer';
import PricingReviewedNote from '@/components/shared/PricingReviewedNote';
import JsonLd from '@/components/seo/JsonLd';
import { serviciosProgramaticos } from '@/data/servicios';
import { SERVICE_CATALOG_ID } from '@/lib/seoSchemas';
import {
  PRECIOS_COP,
  PRECIOS_USD,
  PRECIO_DESDE_PROYECTO_COP,
  PRECIO_DESDE_PROYECTO_USD,
  formatoCop,
  formatoUsd,
} from '@/data/precios';
import { ciudades, CIUDADES_INDEXABLES } from '@/data/ciudades';
import WhatsAppCTA from '@/components/whatsapp/WhatsAppCTA';
import ScrollReveal from '@/components/shared/ScrollReveal';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';
import PageHeader from '@/components/shared/PageHeader';
import SectionHeading from '@/components/shared/SectionHeading';
import CiudadesLista from '@/components/servicios/CiudadesLista';

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'Web Development & Software Services | Colombia',
          description: `Web development, e-commerce, technical SEO, and automation with React and Next.js. US projects from ${PRECIO_DESDE_PROYECTO_USD}.`,
          path: '/servicios',
          locale: 'en',
          ogSubtitle: `Colombia & Remote — From ${PRECIO_DESDE_PROYECTO_USD}`,
          keywords: [
            'hire web developer colombia',
            'full stack developer colombia',
            'professional web development colombia',
            'e-commerce colombia',
            'process automation colombia',
            'technical seo colombia',
          ],
        }
      : {
          title: 'Servicios de Desarrollo Web y Software | Colombia',
          description: `Desarrollo web, e-commerce, SEO técnico y automatización con React y Next.js. Proyectos desde ${PRECIO_DESDE_PROYECTO_COP}.`,
          path: '/servicios',
          locale: 'es',
          ogSubtitle: `Colombia & Remoto — Desde ${PRECIO_DESDE_PROYECTO_COP}`,
          keywords: [
            'contratar desarrollador web colombia',
            'desarrollador full stack colombia',
            'desarrollo web profesional colombia',
            'e-commerce colombia',
            'automatizacion de procesos colombia',
            'seo tecnico colombia',
            'full stack developer colombia',
            'ingeniero de software full stack',
            'aplicaciones web colombia',
            'react developer colombia',
          ],
        }
  );
}

export default async function ServiciosPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';
  const base = isEn ? 'https://omarhernandezrey.com/en' : 'https://omarhernandezrey.com';
  // Las 7 ciudades con página propia indexable — enlazarlas todas desde el
  // hub de servicios ayuda a Google a descubrirlas/rastrearlas más rápido
  // (antes solo se enlazaban las 5 colombianas; Miami y NY solo aparecían
  // como texto plano, sin <Link>).
  const ciudadesPrincipales = ciudades.filter(c => (CIUDADES_INDEXABLES as readonly string[]).includes(c.id));

  const svcName = (s: typeof serviciosProgramaticos[number]) => (isEn ? s.nameEn ?? s.name : s.name);
  const svcDescription = (s: typeof serviciosProgramaticos[number]) =>
    (isEn ? s.descriptionEn ?? s.description : s.description)
      .replace('{ciudad}', 'Colombia').replace('{city}', 'Colombia').replace('{country}', 'Colombia');
  const svcBenefits = (s: typeof serviciosProgramaticos[number]) => (isEn ? s.benefitsEn ?? s.benefits : s.benefits);
  const svcDeliveryTime = (s: typeof serviciosProgramaticos[number]) => (isEn ? s.deliveryTimeEn ?? s.deliveryTime : s.deliveryTime);

  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    'name': isEn ? 'Web Development & Software Services — Omar Hernández Rey' : 'Servicios de Desarrollo Web y Software — Omar Hernández Rey',
    'description': isEn
      ? 'Professional full stack web development, e-commerce, and automation services for Colombia and LATAM.'
      : 'Servicios profesionales de desarrollo web full stack, e-commerce y automatización para Colombia y LATAM.',
    'url': `${base}/servicios`,
    'numberOfItems': serviciosProgramaticos.length,
    'itemListElement': serviciosProgramaticos.map((s, i) => ({
      '@type': 'ListItem',
      'position': i + 1,
      'name': svcName(s),
      'description': svcDescription(s),
      'url': `${base}/servicios/${s.id}`,
    })),
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': isEn ? 'Home' : 'Inicio', 'item': base },
      { '@type': 'ListItem', 'position': 2, 'name': isEn ? 'Services' : 'Servicios', 'item': `${base}/servicios` },
    ],
  };

  const professionalServiceSchema = {
    '@context': 'https://schema.org',
    '@type': 'ProfessionalService',
    '@id': SERVICE_CATALOG_ID,
    'name': isEn ? 'Omar Hernández Rey — Full Stack Web Development Services' : 'Omar Hernández Rey — Servicios de Desarrollo Web Full Stack',
    'url': `${base}/servicios`,
    'telephone': '+573219052878',
    'priceRange': '$$-$$$',
    'areaServed': ['CO', 'US', 'MX', 'AR', 'CL', 'PE'],
    'provider': {
      '@type': 'Person',
      '@id': 'https://omarhernandezrey.com/#person',
    },
    'isPartOf': {
      '@id': 'https://omarhernandezrey.com/#organization',
    },
    'mainEntityOfPage': {
      '@type': 'WebPage',
      '@id': `${base}/servicios`,
    },
    'hasOfferCatalog': {
      '@type': 'OfferCatalog',
      'name': isEn ? 'Web Development Services' : 'Servicios de Desarrollo Web',
      'itemListElement': serviciosProgramaticos.map(s => ({
        '@type': 'Offer',
        'priceCurrency': isEn ? 'USD' : 'COP',
        // El «desde» viaja como número en los datos: no se vuelve a leer del texto.
        'price': isEn ? s.priceFromUsd : s.priceFromCop,
        'itemOffered': {
          '@type': 'Service',
          'name': svcName(s),
          'description': svcDescription(s),
          'url': `${base}/servicios/${s.id}`,
        },
      })),
    },
  };

  const pasos = isEn
    ? [
        { n: '01', title: 'Free consultation', desc: "We talk via video call or WhatsApp. You tell me about your project and I explain how I'd approach it." },
        { n: '02', title: 'Clear proposal', desc: 'You receive a detailed proposal with scope, timeline, and price. No surprises.' },
        { n: '03', title: 'Agile development', desc: 'I work in short sprints. You see progress every week and can give constant feedback.' },
        { n: '04', title: 'Delivery & support', desc: 'I deliver the project production-ready with documentation and post-launch support.' },
      ]
    : [
        { n: '01', title: 'Consulta gratis', desc: 'Hablamos por videollamada o WhatsApp. Me cuentas tu proyecto y yo te explico cómo lo haría.' },
        { n: '02', title: 'Propuesta clara', desc: 'Recibes una propuesta detallada con alcance, tiempos y precio. Sin sorpresas.' },
        { n: '03', title: 'Desarrollo ágil', desc: 'Trabajo por sprints cortos. Ves el avance cada semana y puedes dar feedback constante.' },
        { n: '04', title: 'Entrega y soporte', desc: 'Entrego el proyecto listo para producción con documentación y soporte post-lanzamiento.' },
      ];

  const loc = isEn ? 'en' : 'es';
  const cifras = [
    { label: isEn ? 'Featured projects' : 'Proyectos destacados', value: destacadosMas(loc) },
    { label: isEn ? 'Years of experience' : 'Años de experiencia', value: `${CIFRAS.aniosExperiencia}+` },
    {
      label: isEn ? 'Starting price (USD)' : 'Desde por proyecto (COP)',
      value: isEn ? formatoUsd(PRECIOS_USD.landing.min) : formatoCop(PRECIOS_COP.landing.min),
    },
    { label: isEn ? 'Response time' : 'Tiempo de respuesta', value: respuestaMenosDe(loc) },
  ];

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-text-main flex flex-col selection:bg-primary/30">
        <JsonLd data={itemListSchema} />
        <JsonLd data={breadcrumbSchema} />
        <JsonLd data={professionalServiceSchema} />

        <PageHeader
          kicker={isEn ? 'Full Stack Web Developer · Colombia & Remote' : 'Desarrollador Web Full Stack · Colombia & Remoto'}
          title={isEn ? 'Web Development & Software Services' : 'Servicios de Desarrollo Web y Software'}
          lead={
            isEn
              ? "I'm Omar Hernández, a full stack web developer in Colombia. I build custom websites and applications for companies and entrepreneurs looking to grow digitally. Available for projects in Colombia and remote for the US and LATAM."
              : 'Soy Omar Hernández, desarrollador web full stack en Colombia. Creo webs y aplicaciones a medida para empresas y emprendedores que quieren crecer digitalmente. Disponible para proyectos en Colombia y remoto para USA y LATAM.'
          }
        >
          <ul className="mb-3 flex w-full flex-wrap gap-2" aria-label={isEn ? 'Main technologies' : 'Tecnologías principales'}>
            {['React & Next.js', 'Node.js', 'PostgreSQL', isEn ? 'Technical SEO' : 'SEO Técnico', 'E-commerce'].map((tech) => (
              <li key={tech} className="site-chip">{tech}</li>
            ))}
          </ul>
          <WhatsAppCTA
            message={isEn ? "Hi Omar, I'm coming from the services page. I want to know more about what you offer." : 'Hola Omar, vengo de la página de servicios. Quiero saber más sobre lo que ofreces.'}
            className="site-btn site-btn--primary site-btn--lg w-full sm:w-auto"
          >
            {isEn ? 'Free Consultation' : 'Consulta Gratis'}
            <ArrowRight size={16} aria-hidden="true" />
          </WhatsAppCTA>
          <Link href="#servicios" className="site-btn site-btn--ghost site-btn--lg w-full sm:w-auto">
            {isEn ? 'View all services' : 'Ver todos los servicios'}
          </Link>

          <dl className="mt-8 grid w-full grid-cols-2 gap-x-6 md:grid-cols-4 md:gap-x-8">
            {cifras.map((c) => (
              <div key={c.label} className="border-t border-[color:var(--site-line)] py-3">
                <dt className="font-mono text-[0.6875rem] font-semibold uppercase tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                  {c.label}
                </dt>
                <dd className="mt-1 text-base font-semibold tabular-nums text-text-main">{c.value}</dd>
              </div>
            ))}
          </dl>
        </PageHeader>

        {/* Catálogo */}
        <section id="servicios" className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Service catalog' : 'Catálogo de servicios'}
                title={isEn ? 'What can I do for your business?' : '¿Qué puedo hacer por tu negocio?'}
                lead={
                  isEn
                    ? 'From websites to AI-powered automation systems. Every service is available for clients in Colombia and remote for the US and LATAM.'
                    : 'Desde sitios web hasta sistemas de automatización con IA. Cada servicio está disponible para clientes en Colombia y remoto para USA y LATAM.'
                }
              />
            </ScrollReveal>

            <ScrollReveal y={24}>
              <ul className="border-b border-[color:var(--site-line)]">
                {serviciosProgramaticos.map((servicio) => (
                  <li
                    key={servicio.id}
                    className="group relative grid gap-4 border-t border-[color:var(--site-line)] py-6 md:grid-cols-12 md:gap-x-[var(--grid-gutter)] md:py-8"
                  >
                    <div className="md:col-span-4">
                      <h3 className="font-display text-2xl leading-tight tracking-tight">
                        <Link
                          href={`/servicios/${servicio.id}`}
                          className="text-text-main underline decoration-transparent decoration-1 underline-offset-4 transition-colors duration-base hover:decoration-[color:var(--primary-color)] group-hover:decoration-[color:var(--primary-color)] after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[color:var(--primary-color)]"
                        >
                          {svcName(servicio)}
                        </Link>
                      </h3>
                      <p className="mt-2 font-mono text-xs font-semibold text-[color:var(--site-ink-faint)]">
                        {svcDeliveryTime(servicio)}
                      </p>
                    </div>

                    <div className="md:col-span-5">
                      <p className="max-w-[60ch] text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                        {svcDescription(servicio)}
                      </p>
                      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-snug text-[color:var(--site-ink-soft)] marker:text-[color:var(--site-line-strong)]">
                        {svcBenefits(servicio).slice(0, 3).map((benefit) => (
                          <li key={benefit}>{benefit}</li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex items-center justify-between gap-4 md:col-span-3 md:flex-col md:items-end md:justify-between">
                      <p className="text-base font-semibold tabular-nums text-text-main">
                        {isEn ? `From ${formatoUsd(servicio.priceFromUsd)} USD` : `Desde ${formatoCop(servicio.priceFromCop)} COP`}
                      </p>
                      <span
                        aria-hidden="true"
                        className="inline-flex min-h-11 items-center gap-2 text-[0.9375rem] font-semibold text-text-main underline decoration-[color:var(--site-line-strong)] decoration-1 underline-offset-4 transition-colors duration-base group-hover:decoration-[color:var(--primary-color)]"
                      >
                        {isEn ? 'View service' : 'Ver servicio'}
                        <ArrowRight size={14} />
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </section>

        {/* Cobertura */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'Coverage' : 'Cobertura'}
                title={isEn ? 'I work with clients across Colombia and remote for the US and LATAM' : 'Trabajo con clientes en toda Colombia y en remoto para USA y LATAM'}
                lead={
                  isEn
                    ? 'You can hire my services from anywhere in Colombia. I work 100% remote, with video calls and WhatsApp communication.'
                    : 'Puedes contratar mis servicios desde cualquier ciudad de Colombia. Trabajo 100% remoto, con videollamadas y comunicación por WhatsApp.'
                }
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <CiudadesLista
                ciudades={ciudadesPrincipales}
                servicioId="desarrollo-web"
                etiqueta={isEn ? 'Cities with a local page' : 'Ciudades con página propia'}
              />
              <p className="mt-6 max-w-[60ch] text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                {isEn
                  ? 'Also serving all of Colombia (Cartagena, Pereira, Manizales, and more) and remote for Mexico City, Buenos Aires, Lima, and Santiago.'
                  : 'También atiendo toda Colombia (Cartagena, Pereira, Manizales y más) y en remoto para Ciudad de México, Buenos Aires, Lima y Santiago.'}
              </p>
            </ScrollReveal>
          </div>
        </section>

        {/* Proceso */}
        <section className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                kicker={isEn ? 'How I work' : 'Cómo trabajo'}
                title={isEn ? 'Clear process, real results' : 'Proceso claro, resultados reales'}
              />
            </ScrollReveal>
            <ScrollReveal y={24}>
              <ol className="grid gap-x-[var(--grid-gutter)] md:grid-cols-4">
                {pasos.map((paso) => (
                  <li key={paso.n} className="border-t border-[color:var(--site-line)] py-5 md:pb-0">
                    <p className="font-mono text-xs font-semibold tabular-nums text-[color:var(--site-accent-ink)]">{paso.n}</p>
                    <h3 className="mt-3 font-display text-xl leading-tight tracking-tight text-text-main">{paso.title}</h3>
                    <p className="mt-2 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">{paso.desc}</p>
                  </li>
                ))}
              </ol>
            </ScrollReveal>
          </div>
        </section>

        {/* CTA final */}
        <section className="site-section site-section--band">
          <div className="site-wrap">
            <ScrollReveal y={24}>
              <SectionHeading
                title={isEn ? 'Ready to start your project?' : '¿Listo para arrancar tu proyecto?'}
                lead={
                  isEn
                    ? "The initial consultation is free with no obligation. Tell me your idea and I'll tell you within 24 hours how I can help."
                    : 'La consulta inicial es gratis y sin compromiso. Cuéntame tu idea y te digo en menos de 24 horas cómo puedo ayudarte.'
                }
                className="!mb-8"
              />
              <div className="flex flex-col gap-3 sm:flex-row">
                <WhatsAppCTA
                  message={isEn ? "Hi Omar, I want to hire your web development services. I'd like to schedule a consultation." : 'Hola Omar, quiero contratar tus servicios de desarrollo web. Me gustaría agendar una consulta.'}
                  className="site-btn site-btn--primary site-btn--lg"
                >
                  {isEn ? 'Schedule Free Consultation' : 'Agendar Consulta Gratis'}
                  <ArrowRight size={16} aria-hidden="true" />
                </WhatsAppCTA>
                <Link href="/blog" className="site-btn site-btn--ghost site-btn--lg">
                  {isEn ? 'Read the technical blog' : 'Leer el blog técnico'}
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        <PricingReviewedNote isEn={isEn} />
        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
