import React from 'react';
import { masDeAniosInicial } from '@/data/cifras';
import { buildMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import JsonLd from '@/components/seo/JsonLd';
import { ChevronDown, Clock, MessageCircle, Shield, UserCheck } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import Footer from '@/components/shared/Footer';
import { buildWhatsAppUrl } from '@/config/whatsapp';
import PageHeader from '@/components/shared/PageHeader';
import ScrollReveal from '@/components/shared/ScrollReveal';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';
import { PRECIOS_COP, PRECIOS_USD, desdeCop, desdeUsd } from '@/data/precios';

const BASE_URL = 'https://omarhernandezrey.com';

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'FAQ | Full Stack Web Developer Colombia',
          description: 'How much does a website cost in Colombia? How long does it take? How do payments work? Clear answers on pricing, timelines, and the development process.',
          path: '/faq',
          locale: 'en',
          ogSubtitle: 'Full Stack Web Developer Colombia',
          keywords: [
            'full stack web developer colombia faq',
            'how much does a website cost colombia',
            'how long does a website take',
            'how to hire a web developer',
            'web development pricing 2026',
          ],
        }
      : {
          title: 'Preguntas Frecuentes | Desarrollador Web Colombia',
          description: '¿Cuánto cuesta un sitio web en Colombia? ¿Cuánto tarda? ¿Cómo se paga? Respuestas claras sobre precios, tiempos y proceso de trabajo.',
          path: '/faq',
          locale: 'es',
          ogSubtitle: 'Desarrollador Web Full Stack Colombia',
          keywords: [
            'preguntas frecuentes desarrollador web colombia',
            'cuanto cuesta sitio web colombia',
            'cuanto tarda pagina web',
            'como contratar programador web',
            'precios desarrollo web 2026',
            'desarrollador web full stack colombia preguntas',
          ],
        }
  );
}

const CATEGORIES_ES = [
  {
    title: 'Precios & Pagos',
    faqs: [
      {
        q: '¿Cuánto cuesta una landing page o sitio web en Colombia?',
        a: `Las landing pages profesionales van desde ${desdeCop(PRECIOS_COP.landing)}. Sitios corporativos desde ${desdeCop(PRECIOS_COP.corporativo)}. E-commerce desde ${desdeCop(PRECIOS_COP.ecommerce)}. El precio final depende de funcionalidades: integraciones de pago, formularios avanzados, panel de administración, etc. Usa mi calculadora para obtener un estimado en 2 minutos.`
      },
      {
        q: '¿Qué métodos de pago aceptas para proyectos en Colombia y USA?',
        a: 'Para clientes en USA y en el exterior: PayPal (USD/EUR). Para Colombia: Wompi (tarjetas, PSE, Nequi, Bancolombia) y transferencias bancarias. El esquema estándar es 50% al iniciar el proyecto y 50% al entregar.'
      },
      {
        q: '¿Ofreces mantenimiento web después de entregar el proyecto?',
        a: `Sí. Tengo planes de mantenimiento mensual desde ${desdeCop(PRECIOS_COP.mantenimiento)}. Incluyen actualizaciones de seguridad, backups semanales, monitoreo de uptime 24/7 y soporte técnico prioritario por email con respuesta en 24h.`
      },
      {
        q: '¿Cuánto cobra un desarrollador web full stack independiente en Colombia vs una agencia?',
        a: 'Un desarrollador full stack senior en Colombia cobra un 30-50% menos que una agencia local, manteniendo la misma calidad técnica. La razón: sin costos de oficina, account managers ni estructura corporativa. Todo el presupuesto va al desarrollo real de tu proyecto.'
      },
    ]
  },
  {
    title: 'Tecnología & Proceso',
    faqs: [
      {
        q: '¿Qué tecnologías usas para desarrollar sitios web y apps?',
        a: 'Desarrollo exclusivamente con Next.js 15+ y React para el frontend, Node.js para el backend y PostgreSQL/Supabase para bases de datos. Esta combinación garantiza los mejores resultados en Core Web Vitals, SEO técnico y escalabilidad. Supera a cualquier CMS tradicional en rendimiento y flexibilidad.'
      },
      {
        q: '¿El diseño web está incluido en el precio del proyecto?',
        a: 'Sí, el diseño está incluido. El proceso integra una fase de diseño en Figma centrada en conversión y experiencia de usuario. Creamos mockups para tu aprobación antes de escribir una sola línea de código. Puedes solicitar ajustes hasta quedar 100% satisfecho.'
      },
      {
        q: '¿El código fuente del proyecto me pertenece a mí?',
        a: 'Sí. Al completar el pago total, se transfieren todos los derechos del código fuente. El software es un activo de tu empresa. Te entrego acceso completo a los repositorios en GitHub y acceso admin a todos los servicios (hosting, dominio, base de datos).'
      },
    ]
  },
  {
    title: 'Tiempos & Logística',
    faqs: [
      {
        q: '¿Cuánto tarda en estar listo mi sitio web o aplicación?',
        a: 'Landing pages: 3-7 días hábiles. Sitios corporativos (5-10 páginas): 2-4 semanas. E-commerce: 3-6 semanas. Aplicaciones web a medida: 4-8 semanas. Los tiempos dependen de la complejidad y de qué tan rápido revisas y apruebas los entregables.'
      },
      {
        q: '¿Quién controla el hosting y el dominio de mi sitio?',
        a: 'Tú. Configuramos todo a tu nombre: dominio, hosting en Vercel/AWS/Google Cloud y base de datos. Recibes acceso administrador completo desde el día 1. No dependes de mí para renovaciones ni cambios de proveedor en el futuro.'
      },
      {
        q: '¿Ofreces garantía si algo falla después de lanzar el proyecto?',
        a: 'Sí. Cada proyecto incluye 30 días de garantía post-lanzamiento sin costo adicional. Durante ese periodo resuelvo cualquier bug técnico de forma prioritaria. Después del período de garantía, puedo continuar el soporte mediante un plan de mantenimiento mensual.'
      },
    ]
  },
  {
    title: 'Colombia & USA',
    faqs: [
      {
        q: '¿Puedes hacer proyectos para clientes fuera de Colombia, como en USA?',
        a: 'Sí. Atiendo clientes en USA, Canadá, España y toda LATAM 100% en remoto. Trabajo cómodamente en horario UTC-5. Me comunico en español (nativo) e inglés (nivel intermedio B1) por Slack, email y videollamadas.'
      },
      {
        q: '¿Cuántos proyectos has entregado y cuánta experiencia tienes?',
        a: `${masDeAniosInicial('es')} de experiencia como Full Stack Developer, con proyectos propios como FlexiCommerce (e-commerce con pagos reales vía Wompi) y JARVIS Local (asistente de IA por voz) para clientes en Colombia y remoto en LATAM y USA. Estoy cursando Ingeniería de Software en el Politécnico Grancolombiano (grado previsto noviembre 2026) y soy Tecnólogo en Análisis y Desarrollo de Sistemas de Información (SENA, 2022).`
      },
    ]
  },
];

const CATEGORIES_EN = [
  {
    title: 'Pricing & Payments',
    faqs: [
      {
        q: 'How much does a landing page or website cost in Colombia?',
        a: `Professional landing pages start at ${desdeUsd(PRECIOS_USD.landing)}. Corporate websites start at ${desdeUsd(PRECIOS_USD.corporativo)}. E-commerce stores start at ${desdeUsd(PRECIOS_USD.ecommerce)}. The final price depends on features: payment integrations, advanced forms, admin panels, etc. Use my calculator to get an estimate in 2 minutes.`
      },
      {
        q: 'What payment methods do you accept for projects in the US and abroad?',
        a: 'For clients in the US and abroad: PayPal (USD/EUR). For Colombia: Wompi (cards, PSE, Nequi, Bancolombia) and bank transfers. The standard schedule is 50% to start the project and 50% on delivery.'
      },
      {
        q: 'Do you offer web maintenance after delivering the project?',
        a: `Yes. I offer monthly maintenance plans starting at ${desdeUsd(PRECIOS_USD.mantenimiento)}. They include security updates, weekly backups, 24/7 uptime monitoring, and priority technical support by email with a 24h response time.`
      },
      {
        q: 'How much does an independent full stack web developer in Colombia charge vs. an agency?',
        a: 'A senior full stack developer in Colombia charges 30-50% less than a local agency while maintaining the same technical quality. The reason: no office overhead, account managers, or corporate structure — the full budget goes into actually building your project.'
      },
    ]
  },
  {
    title: 'Technology & Process',
    faqs: [
      {
        q: 'What technologies do you use to build websites and apps?',
        a: 'I build exclusively with Next.js 15+ and React on the frontend, Node.js on the backend, and PostgreSQL/Supabase for databases. This stack delivers the best results in Core Web Vitals, technical SEO, and scalability — it outperforms any traditional CMS in speed and flexibility.'
      },
      {
        q: 'Is web design included in the project price?',
        a: 'Yes, design is included. The process includes a Figma design phase focused on conversion and user experience. We create mockups for your approval before writing a single line of code, and you can request adjustments until you\'re fully satisfied.'
      },
      {
        q: 'Do I own the source code of the project?',
        a: 'Yes. Once payment is completed in full, all source code rights are transferred to you. The software is an asset of your company — you get full access to the GitHub repositories and admin access to every service (hosting, domain, database).'
      },
    ]
  },
  {
    title: 'Timelines & Logistics',
    faqs: [
      {
        q: 'How long will my website or app take to be ready?',
        a: 'Landing pages: 3-7 business days. Corporate sites (5-10 pages): 2-4 weeks. E-commerce: 3-6 weeks. Custom web apps: 4-8 weeks. Timelines depend on complexity and how quickly you review and approve deliverables.'
      },
      {
        q: 'Who controls the hosting and domain for my site?',
        a: 'You do. Everything is set up under your name: domain, hosting on Vercel/AWS/Google Cloud, and database. You get full admin access from day one — you\'re never dependent on me for renewals or provider changes down the line.'
      },
      {
        q: 'Do you offer a guarantee if something breaks after launch?',
        a: 'Yes. Every project includes a 30-day post-launch guarantee at no extra cost. During that period, I fix any technical bug as a priority. After the guarantee period, I can continue support through a monthly maintenance plan.'
      },
    ]
  },
  {
    title: 'Colombia & USA',
    faqs: [
      {
        q: 'Can you take on projects for clients outside Colombia, like in the US?',
        a: 'Yes. I work with clients in the US, Canada, Spain, and across LATAM, 100% remote. I work comfortably in the UTC-5 time zone, communicating in Spanish (native) and English (intermediate, B1) via Slack, email, and video calls.'
      },
      {
        q: 'How many projects have you delivered, and how much experience do you have?',
        a: `${masDeAniosInicial('en')} of experience as a Full Stack Developer, with projects of my own like FlexiCommerce (e-commerce with real payments via Wompi) and JARVIS Local (voice AI assistant) for clients in Colombia and remotely across LATAM and the US. I\'m completing a Software Engineering degree at Politécnico Grancolombiano (expected graduation November 2026) and hold a degree in Information Systems Analysis and Development from SENA (2022).`
      },
    ]
  },
];

export default async function FAQPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';
  const CATEGORIES = isEn ? CATEGORIES_EN : CATEGORIES_ES;
  const allFaqs = CATEGORIES.flatMap(c => c.faqs);
  const pageUrl = isEn ? `${BASE_URL}/en/faq` : `${BASE_URL}/faq`;

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": pageUrl,
    "url": pageUrl,
    "name": isEn ? "FAQ — Full Stack Web Developer Colombia" : "Preguntas Frecuentes — Desarrollador Web Full Stack Colombia",
    "inLanguage": isEn ? "en" : "es",
    "mainEntity": allFaqs.map(faq => ({
      "@type": "Question",
      "name": faq.q,
      "acceptedAnswer": {
        "@type": "Answer",
        "text": faq.a,
      },
    })),
  };

  const breadcrumbSchema = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      { "@type": "ListItem", "position": 1, "name": isEn ? "Home" : "Inicio", "item": isEn ? `${BASE_URL}/en` : BASE_URL },
      { "@type": "ListItem", "position": 2, "name": isEn ? "FAQ" : "Preguntas Frecuentes", "item": pageUrl },
    ],
  };

  return (
    <SmoothScrollProvider>
    <div className="min-h-screen bg-background text-text-main flex flex-col selection:bg-primary/30 font-main">
      <main className="flex-1 w-full min-w-0">
        <JsonLd data={faqSchema} />
        <JsonLd data={breadcrumbSchema} />

        <PageHeader
          kicker={isEn ? 'Customer Support Center' : 'Centro de Soporte'}
          title={isEn ? 'Protocols & Inquiries' : 'Protocolos y Consultas'}
          lead={
            isEn
              ? "Direct answers on pricing, timelines, technologies, and the work process. Full stack web developer available for Colombia and the US."
              : "Respuestas directas sobre precios, tiempos, tecnologías y proceso de trabajo. Desarrollador web full stack disponible para Colombia y USA."
          }
          meta={isEn ? `${allFaqs.length} questions` : `${allFaqs.length} preguntas`}
        />

        <section className="site-section site-section--rule">
          <div className="site-wrap grid gap-10 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-16">
            <nav
              aria-label={isEn ? 'Categories' : 'Categorías'}
              className="lg:sticky lg:top-28 lg:self-start"
            >
              <ul className="flex flex-wrap gap-2 lg:flex-col lg:gap-0">
                {CATEGORIES.map((category, idx) => (
                  <li key={category.title} className="lg:border-t lg:border-[color:var(--site-line)] lg:first:border-t-0">
                    <a
                      href={`#faq-cat-${idx + 1}`}
                      className="inline-flex min-h-11 items-center rounded-chip border border-[color:var(--site-line-strong)] px-3 text-sm font-semibold text-[color:var(--site-ink-soft)] transition-colors duration-fast hover:text-text-main focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary lg:flex lg:rounded-none lg:border-0 lg:px-0"
                    >
                      {category.title}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>

            <div className="min-w-0 space-y-14 lg:space-y-20">
              {CATEGORIES.map((category, idx) => (
                <ScrollReveal key={category.title}>
                  <section aria-labelledby={`faq-cat-${idx + 1}`} className="scroll-mt-24">
                    <h2 id={`faq-cat-${idx + 1}`} className="site-title site-title--sm scroll-mt-24">
                      {category.title}
                    </h2>
                    <div className="mt-6 border-b border-[color:var(--site-line)]">
                      {category.faqs.map((faq) => (
                        <details key={faq.q} className="group border-t border-[color:var(--site-line)]">
                          <summary className="flex min-h-12 cursor-pointer list-none items-start justify-between gap-4 py-4 font-main text-base font-semibold leading-snug text-text-main transition-colors duration-fast hover:text-[color:var(--site-accent-ink)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary [&::-webkit-details-marker]:hidden">
                            <span>{faq.q}</span>
                            <ChevronDown
                              aria-hidden
                              size={20}
                              className="mt-0.5 shrink-0 text-[color:var(--site-ink-faint)] transition-transform duration-base ease-out-expo group-open:rotate-180"
                            />
                          </summary>
                          <div className="site-prose pb-6 pr-8">
                            <p>{faq.a}</p>
                          </div>
                        </details>
                      ))}
                    </div>
                  </section>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </section>

        <section className="site-section site-section--band">
          <div className="site-wrap">
          <div className="max-w-[52rem]">
            <h2 className="site-title">
              {isEn ? "Don't see your question here?" : "¿Tu pregunta no está aquí?"}
            </h2>
            <p className="site-lead mt-4">
              {isEn
                ? "Every project is different. Tell me your situation and I'll give you a personalized answer. Free initial consultation, no obligation."
                : "Cada proyecto es diferente. Cuéntame tu situación y te doy una respuesta personalizada. Consulta inicial gratis, sin compromiso."}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a
                href={buildWhatsAppUrl(
                  isEn
                    ? 'Hi Omar, I have a question that isn\'t in your FAQ.'
                    : 'Hola Omar, tengo una pregunta que no está en tus FAQ.',
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="site-btn site-btn--primary"
              >
                <MessageCircle size={16} aria-hidden />
                {isEn ? "Direct WhatsApp" : "WhatsApp Directo"}
              </a>
              <Link href="/calculadora" className="site-btn site-btn--ghost">
                {isEn ? "Calculate Budget" : "Calcular Presupuesto"}
              </Link>
            </div>
            <ul className="mt-10 flex flex-wrap gap-2 border-t border-[color:var(--site-line)] pt-6">
              <TrustItem icon={<Shield size={14} aria-hidden />} text={isEn ? "Secure Protocol" : "Protocolo Seguro"} />
              <TrustItem icon={<UserCheck size={14} aria-hidden />} text={isEn ? "Verified Identity" : "Identidad Verificada"} />
              <TrustItem icon={<Clock size={14} aria-hidden />} text={isEn ? "High Availability" : "Alta Disponibilidad"} />
            </ul>
          </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
    </SmoothScrollProvider>
  );
}

function TrustItem({ icon, text }: { icon: React.ReactNode, text: string }) {
  return (
    <li className="site-chip inline-flex items-center gap-2">
      {icon}
      {text}
    </li>
  );
}
