import React from 'react';
import { Metadata } from 'next';
import { buildMetadata } from '@/lib/seo';
import { ArrowLeft } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import Footer from '@/components/shared/Footer';
import PageHeader from '@/components/shared/PageHeader';

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'Privacy Policy & Data Protection | Omar Hernández Rey',
          description: 'Privacy policy and personal data protection for omarhernandezrey.com: what we collect, why we collect it, and your rights under Colombian Law 1581.',
          path: '/privacidad',
          locale: 'en',
        }
      : {
          title: 'Política de Privacidad y Habeas Data | Omar Hernández Rey',
          description: 'Política de tratamiento de datos personales de omarhernandezrey.com conforme a la Ley 1581 de 2012 de Colombia: derechos, finalidades y contacto.',
          path: '/privacidad',
          locale: 'es',
        }
  );
}

export default async function PrivacidadPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';

  return (
    <div className="min-h-screen bg-background text-text-main flex flex-col selection:bg-primary/30 font-main">

      <main className="flex-1 w-full min-w-0">

        <PageHeader
          kicker={isEn ? 'Global Compliance Standards' : 'Legal Compliance Unit'}
          title={isEn ? 'Privacy Protocol' : 'Protocolo de Privacidad'}
          meta={
            <>
              <span className="block">{isEn ? 'Last Revision' : 'Última Revisión'}</span>
              <span className="block font-semibold text-[color:var(--site-ink-soft)]">{isEn ? 'April 15, 2026' : '15 de Abril, 2026'}</span>
              <span className="block">{isEn ? 'Global Availability' : 'Vigencia Activa'}</span>
            </>
          }
        />

        <div className="site-section site-section--rule">
        <div className="site-wrap">
        <div className="max-w-[52rem]">
          {isEn ? (
            <>
              <section>
                <p className="site-prose text-lg">
                  In accordance with <strong>Law 1581 of 2012</strong> (Habeas Data Law) of the Republic of Colombia and international GDPR principles, I, <strong>Omar Hernández Rey</strong>, hereby establish the following protocols for the processing of personal information collected within this digital ecosystem.
                </p>
              </section>

              <div className="mt-10">
                <LegalBlock
                  number="01"
                  title="Data Controller"
                  content="The entity responsible for the administration and custody of your data assets is Omar Hernández Rey, with operational residence in Bogotá, Colombia. For any rectification, inquiry, or deletion request, the following communication channel is enabled: omarhernandezrey@gmail.com."
                />

                <LegalBlock
                  number="02"
                  title="Scope of Data Collection"
                  content="Our AI system and contact terminals capture the following metadata:"
                  list={[
                    'Corporate Identity (Full Name)',
                    'Communication Channels (Email, WhatsApp)',
                    'Organizational Context (Company/Entity name)',
                    'Technical Transcription of project requirements and objectives'
                  ]}
                />

                <LegalBlock
                  number="03"
                  title="Operational Purpose"
                  content="Captured information is utilized under optimization protocols for:"
                  list={[
                    'Technical feasibility analysis and inquiry response',
                    'Generation of commercial proposals and technical dossiers',
                    'Logistical coordination of discovery sessions',
                    'Maintaining communication integrity throughout the project lifecycle'
                  ]}
                />

                <LegalBlock
                  number="04"
                  title="Third-Party Infrastructure"
                  content="To ensure service resilience, data is processed within high-security infrastructures:"
                  list={[
                    'Supabase: Relational storage with encryption at rest.',
                    'Groq / Meta AI: Natural language processing via open-source models.'
                  ]}
                  extra="Under no circumstances is metadata commercialized for third-party advertising purposes."
                />

                <LegalBlock
                  number="05"
                  title="Subject Rights"
                  content="According to current regulations, you maintain sovereignty over your data for:"
                  list={[
                    'Immediate knowledge, update, and rectification.',
                    'Request for permanent deletion (Right to be Forgotten).',
                    'Unilateral revocation of processing consent.'
                  ]}
                />
              </div>

              <footer className="mt-12 border-t border-[color:var(--site-line)] pt-6">
                <p className="text-sm leading-relaxed text-[color:var(--site-ink-faint)]">
                  By interacting with the intelligent assistant or contact protocols, you freely and consciously authorize the processing of your information under these guidelines.
                </p>
              </footer>
            </>
          ) : (
            <>
              <section>
                <p className="site-prose text-lg">
                  En cumplimiento estricto de la <strong>Ley 1581 de 2012</strong> (Ley de Habeas Data) de la República de Colombia y los estándares internacionales de protección de datos, yo, <strong>Omar Hernández Rey</strong>, establezco los siguientes protocolos para el tratamiento de la información personal recolectada en este ecosistema digital.
                </p>
              </section>

              <div className="mt-10">
                <LegalBlock
                  number="01"
                  title="Responsable del Tratamiento"
                  content="La entidad responsable de la administración y custodia de sus activos de información es Omar Hernández Rey, con residencia operativa en Bogotá, Colombia. Para cualquier requerimiento de rectificación, consulta o eliminación, se habilita el canal de comunicación: omarhernandezrey@gmail.com."
                />

                <LegalBlock
                  number="02"
                  title="Dimensión de Datos Recopilados"
                  content="Nuestro sistema de IA y terminales de contacto capturan los siguientes metadatos:"
                  list={[
                    'Identidad corporativa (Nombre y Apellidos)',
                    'Canales de comunicación (Email, WhatsApp)',
                    'Contexto organizacional (Nombre de empresa/entidad)',
                    'Transcripción técnica de requerimientos y objetivos de proyecto'
                  ]}
                />

                <LegalBlock
                  number="03"
                  title="Finalidad Operativa"
                  content="La información capturada se utiliza bajo protocolos de optimización para:"
                  list={[
                    'Análisis de viabilidad técnica y respuesta a consultas',
                    'Generación de propuestas comerciales y dossiers técnicos',
                    'Coordinación logística de sesiones de descubrimiento',
                    'Mantenimiento de la integridad en la comunicación del proyecto'
                  ]}
                />

                <LegalBlock
                  number="04"
                  title="Infraestructura de Terceros"
                  content="Para garantizar la resiliencia del servicio, los datos se procesan en infraestructuras de alta seguridad:"
                  list={[
                    'Supabase: Almacenamiento relacional bajo cifrado en reposo.',
                    'Groq / Meta AI: Procesamiento de lenguaje natural bajo modelos open-source.'
                  ]}
                  extra="Bajo ninguna circunstancia se realiza la comercialización de metadatos con fines publicitarios de terceros."
                />

                <LegalBlock
                  number="05"
                  title="Derechos del Titular"
                  content="De acuerdo a la normativa vigente, usted mantiene la soberanía sobre sus datos para:"
                  list={[
                    'Conocimiento, actualización y rectificación inmediata.',
                    'Solicitud de supresión definitiva (Derecho al Olvido).',
                    'Revocación del consentimiento de tratamiento de forma unilateral.'
                  ]}
                />
              </div>

              <footer className="mt-12 border-t border-[color:var(--site-line)] pt-6">
                <p className="text-sm leading-relaxed text-[color:var(--site-ink-faint)]">
                  Al interactuar con el asistente inteligente o los protocolos de contacto, usted autoriza de forma libre y consciente el tratamiento de su información bajo estas directrices.
                </p>
              </footer>
            </>
          )}

        {/* Global Navigation */}
        <nav className="mt-16 flex flex-wrap gap-x-8 gap-y-2 border-t border-[color:var(--site-line)] pt-6">
          <Link href="/" locale={locale} className="site-link inline-flex min-h-11 items-center gap-2">
            <ArrowLeft size={14} aria-hidden />
            {isEn ? 'Back to Control Center' : 'Volver al Centro de Control'}
          </Link>
          <Link href="/privacidad" locale={isEn ? 'es' : 'en'} className="site-link inline-flex min-h-11 items-center">
            {isEn ? 'Versión en Español' : 'English Version'}
          </Link>
        </nav>

        </div>
        </div>
        </div>

      </main>

      <Footer />
    </div>
  );
}

function LegalBlock({ number, title, content, list, extra }: { number: string, title: string, content: string, list?: string[], extra?: string }) {
  return (
    <section className="border-t border-[color:var(--site-line)] py-8 first:border-t-0 first:pt-0">
      <h2 className="site-title site-title--sm flex items-baseline gap-4">
        <span className="font-mono-label text-xs text-[color:var(--site-ink-faint)]" aria-hidden>{number}</span>
        {title}
      </h2>
      <div className="site-prose mt-4">
        <p>{content}</p>
        {list && (
          <ul className="list-disc space-y-2 pl-5 marker:text-[color:var(--site-ink-faint)]">
            {list.map((item, i) => (
              <li key={i}>{item}</li>
            ))}
          </ul>
        )}
        {extra && <p><strong>{extra}</strong></p>}
      </div>
    </section>
  );
}
