import React from 'react';
import type { ReactNode } from 'react';
import { buildMetadata } from '@/lib/seo';
import { buildProfilePageSchema } from '@/lib/seoSchemas';
import type { Metadata } from 'next';
import { Link } from '@/i18n/navigation';
import { ArrowRight, Code2, MapPin, ExternalLink, ShoppingCart, Zap, Search, Target } from 'lucide-react';
import Footer from '@/components/shared/Footer';
import JsonLd from '@/components/seo/JsonLd';
import { OMAR_PROFILE } from '@/data/omarProfile';
import PageHeader from '@/components/shared/PageHeader';
import SectionHeading from '@/components/shared/SectionHeading';
import ScrollReveal from '@/components/shared/ScrollReveal';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';
import { getEducation, getProjects, getSkills, getTimeline } from '@/lib/portfolio/repository';

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'About Me | Full Stack Software Engineer Colombia',
          description: 'Full Stack Developer with 3+ years of experience in React, Next.js, Node.js, and AI. Projects in Colombia and remote for US clients.',
          path: '/sobre-mi',
          locale: 'en',
          ogSubtitle: 'Full Stack Software Engineer | Colombia',
          keywords: [
            'full stack developer colombia',
            'web developer bogota',
            'software engineer colombia',
            'react developer colombia',
            'next.js developer colombia',
            'node.js developer colombia',
            'remote web development colombia',
          ],
        }
      : {
          title: 'Sobre Mí | Ingeniero de Software Full Stack Colombia',
          description: 'Desarrollador Full Stack con 3+ años de experiencia en React, Next.js, Node.js e IA. Proyectos en Colombia y remoto para clientes de USA.',
          path: '/sobre-mi',
          locale: 'es',
          ogSubtitle: 'Ingeniero de Software Full Stack | Colombia',
          keywords: [
            'desarrollador full stack colombia',
            'programador web bogotá',
            'ingeniero de software colombia',
            'desarrollador react colombia',
            'desarrollador next.js colombia',
            'desarrollador node.js colombia',
            'desarrollo web colombia remoto',
          ],
        }
  );
}

/**
 * Resúmenes de esta página (T-06): antes `educationDataEs/En`, `projectsEs/En`
 * y `coreSkillsEs/En` retecleaban a mano el contenido de `educationData`,
 * `projectsData` y `skillsData` — y ya se habían desviado (la descripción de
 * "DevOps & CI/CD" decía algo distinto aquí que en `skillsData`). Ahora los
 * HECHOS (título, institución, fechas, certificado, tecnologías, demo,
 * repositorio, porcentaje, color) se leen con `getEducation()`/`getProjects()`/
 * `getSkills()` más abajo, la misma fuente que usa el resto del sitio. Lo que
 * queda aquí es solo la prosa: el resumen de educación y de proyectos es más
 * corto que el de la ficha completa (/#educacion, /#proyectos), así que esas
 * dos descripciones SÍ son propias de esta página, no una copia. Las de
 * habilidades, en cambio, resultaron ser literalmente iguales a las de
 * `skillsData` (solo había 8, y `skillsData` también tiene 8): esas ya no se
 * repiten en ningún lado.
 */

// Un resumen por cada una de las 4 primeras categorías de getEducation()
// (Universidad, SENA, Talento Tech, ITCertificate), en ese orden.
const RESUMEN_EDUCACION_DESTACADA: { es: string; en: string }[] = [
  {
    es: 'Próximo a graduarme como Ingeniero de Software del Politécnico Grancolombiano, donde he desarrollado sólidas competencias en desarrollo de software, arquitectura de sistemas y metodologías ágiles.',
    en: 'About to graduate as a Software Engineer from Politécnico Grancolombiano, where I built solid skills in software development, systems architecture, and agile methodologies.',
  },
  {
    es: 'Cursé y aprobé el programa de formación profesional integral en Análisis y Desarrollo de Sistemas de Información, donde desarrollé competencias en análisis, diseño, desarrollo, implementación y mantenimiento de sistemas informáticos.',
    en: 'Completed the comprehensive professional training program in Information Systems Analysis and Development, building skills in analysis, design, development, implementation, and maintenance of software systems.',
  },
  {
    es: 'Participé en el bootcamp de nivel avanzado en Desarrollo Web Full Stack, enfocado en adquirir competencias prácticas en tecnologías modernas para el desarrollo de aplicaciones web completas.',
    en: 'Took part in the advanced-level Full Stack Web Development bootcamp, focused on gaining hands-on skills in modern technologies for building complete web applications.',
  },
  {
    es: 'Obtuve la certificación como especialista certificado en desarrollo web Full Stack, demostrando habilidades avanzadas en el desarrollo y gestión de aplicaciones web completas.',
    en: 'Earned certification as a Full Stack Developer Certified Specialist, demonstrating advanced skills in building and managing complete web applications.',
  },
];

// Proyectos destacados aquí, identificados por su repositorio (no por
// posición, para no depender del orden en que getProjects() los devuelva).
// El orden de este array es el orden en que se muestran.
const PROYECTOS_DESTACADOS: { repository: string; resumen: { es: string; en: string } }[] = [
  {
    repository: 'https://github.com/omarhernandezrey/57-curso-react-patrones-render',
    resumen: {
      es: 'Aplicación moderna y completa de gestión de tareas construida con React 18 y Zustand. Incluye sistema avanzado de recordatorios con alertas de audio, dashboard estadístico, subtareas anidadas, etiquetado por colores, notas enriquecidas, timer Pomodoro, persistencia en localStorage, temas claro/oscuro, animaciones suaves y diseño responsive Mobile-First.',
      en: 'A modern, full-featured task management app built with React 18 and Zustand. Includes an advanced reminder system with audio alerts, a stats dashboard, nested subtasks, color tagging, rich notes, a Pomodoro timer, localStorage persistence, light/dark themes, smooth animations, and a Mobile-First responsive design.',
    },
  },
  {
    repository: 'https://github.com/omarhernandezrey/56-curso-react-practico-clase-21',
    resumen: {
      es: 'Plataforma e-commerce completa construida con React 18, Context API, React Router v6 y Tailwind CSS. Incluye sistema de autenticación JWT con validaciones profesionales, carrito de compras persistente, catálogo dinámico integrado con API pública, gestión de órdenes, panel de cuenta de usuario, y backend escalable con Express, Prisma ORM y PostgreSQL.',
      en: 'A complete e-commerce platform built with React 18, Context API, React Router v6, and Tailwind CSS. Includes JWT authentication with professional-grade validation, a persistent shopping cart, a dynamic catalog integrated with a public API, order management, a user account panel, and a scalable backend with Express, Prisma ORM, and PostgreSQL.',
    },
  },
  {
    repository: 'https://github.com/omarhernandezrey/diccionario-dev',
    resumen: {
      es: 'Plataforma completa de aprendizaje para desarrollo web con más de 200 términos técnicos en español. Incluye búsqueda inteligente, preview interactivo de código, módulos de entrenamiento (quizzes, entrevistas en vivo), sistema de autenticación JWT, panel de administración, API REST documentada con OpenAPI, extensiones para navegador y VS Code. Desplegado en Vercel con PostgreSQL, Redis y arquitectura escalable.',
      en: 'A complete learning platform for web development with 200+ technical terms in Spanish. Includes smart search, interactive code previews, training modules (quizzes, live interviews), JWT authentication, an admin panel, an OpenAPI-documented REST API, and browser/VS Code extensions. Deployed on Vercel with PostgreSQL, Redis, and a scalable architecture.',
    },
  },
];

/** `{es,en}` o cadena plana (así llega `educationData` cuando la base no responde); nunca null. */
function elegirIdioma(valor: { es: string; en: string } | string | null | undefined, isEn: boolean): string {
  if (valor == null) return '';
  if (typeof valor === 'string') return valor;
  return (isEn ? valor.en : valor.es) || valor.es;
}

/** «95%» → 95, acotado a 0–100, para `aria-valuenow` y el ancho de la barra. */
function porcentajeNumerico(valor: string): number {
  return Math.min(100, Math.max(0, parseInt(valor.replace('%', ''), 10) || 0));
}

const servicesEs = [
  { name: 'Desarrollo Web', icon: <Code2 size={20} />, href: '/servicios/desarrollo-web', description: 'Sitios web profesionales con Next.js y React. Diseño responsive, SEO incluido y panel de administración.' },
  { name: 'E-commerce', icon: <ShoppingCart size={20} />, href: '/servicios/e-commerce', description: 'Tiendas online completas con pagos integrados, gestión de inventario y panel intuitivo.' },
  { name: 'Automatización', icon: <Zap size={20} />, href: '/servicios/automatizacion', description: 'Eliminación de tareas repetitivas integrando tus herramientas favoritas.' },
  { name: 'SEO Técnico', icon: <Search size={20} />, href: '/servicios/seo-tecnico', description: 'Auditoría y optimización SEO completa. Core Web Vitals, Schema.org y ranking real en Google.' },
  { name: 'Landing Pages', icon: <Target size={20} />, href: '/servicios/landing-page', description: 'Páginas de aterrizaje optimizadas para conversión con A/B testing y análisis de comportamiento.' },
];

const servicesEn = [
  { name: 'Web Development', icon: <Code2 size={20} />, href: '/servicios/desarrollo-web', description: 'Professional websites with Next.js and React. Responsive design, SEO included, and an admin panel.' },
  { name: 'E-commerce', icon: <ShoppingCart size={20} />, href: '/servicios/e-commerce', description: 'Complete online stores with integrated payments, inventory management, and an intuitive panel.' },
  { name: 'Automation', icon: <Zap size={20} />, href: '/servicios/automatizacion', description: 'Eliminate repetitive tasks by integrating your favorite tools.' },
  { name: 'Technical SEO', icon: <Search size={20} />, href: '/servicios/seo-tecnico', description: 'Complete SEO audit and optimization. Core Web Vitals, Schema.org, and real Google rankings.' },
  { name: 'Landing Pages', icon: <Target size={20} />, href: '/servicios/landing-page', description: 'Conversion-optimized landing pages with A/B testing and behavior analysis.' },
];

// Los 4 hitos del timeline (ES y EN) vivían aquí inline, con el icono en JSX.
// Ahora son datos puros en src/lib/portfolio/source/timeline.ts, con `iconKey`
// en vez del componente. La página nunca pintaba ese icono: el render no cambia.

export default async function SobreMiPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';

  const [educacionCanonica, proyectosCanonicos, skillsCanonicas, timelineCanonico] = await Promise.all([
    getEducation(),
    getProjects(),
    getSkills(),
    getTimeline(),
  ]);

  const pick = (v: { es: string; en: string } | string | null | undefined) => elegirIdioma(v, isEn);

  const educationData = educacionCanonica.slice(0, 4).map((categoria, i) => {
    const item = categoria.items[0];
    if (!item) {
      throw new Error(`sobre-mi: la categoría de educación en la posición ${i} no tiene ítems`);
    }
    return {
      title: pick(item.title),
      institution: pick(item.institution),
      duration: pick(item.duration),
      description: pick(RESUMEN_EDUCACION_DESTACADA[i] ?? { es: '', en: '' }),
      category: pick(categoria.category),
      certificate: item.certificate ?? null,
    };
  });

  const projects = PROYECTOS_DESTACADOS.map(({ repository, resumen }) => {
    const proyecto = proyectosCanonicos.find((p) => p.repository === repository);
    if (!proyecto) {
      throw new Error(`sobre-mi: proyecto destacado no encontrado en getProjects(): ${repository}`);
    }
    return {
      title: pick(proyecto.title),
      description: pick(resumen),
      technologies: proyecto.technologies,
      demo: proyecto.demo,
      repository: proyecto.repository,
    };
  });

  const coreSkills = skillsCanonicas.map((skill) => ({
    name: pick(skill.name),
    percentage: skill.percentage,
    description: pick(skill.description),
  }));

  const services = isEn ? servicesEn : servicesEs;
  const timeline = isEn ? timelineCanonico.en : timelineCanonico.es;

  const pageUrl = isEn ? 'https://omarhernandezrey.com/en/sobre-mi' : 'https://omarhernandezrey.com/sobre-mi';

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    'itemListElement': [
      { '@type': 'ListItem', 'position': 1, 'name': isEn ? 'Home' : 'Inicio', 'item': isEn ? 'https://omarhernandezrey.com/en' : 'https://omarhernandezrey.com' },
      { '@type': 'ListItem', 'position': 2, 'name': isEn ? 'About Me' : 'Sobre Mí', 'item': pageUrl },
    ],
  };

  const experiencia: { clave: string; titulo: ReactNode; periodo?: string; descripcion: string; tecnologias?: string[] }[] = [
    {
      clave: 'full-stack',
      titulo: (
        <h3 className="site-title site-title--sm">
          {isEn ? 'Full Stack Web Developer' : 'Desarrollador Web Full Stack'}
        </h3>
      ),
      descripcion: isEn
        ? "Since 2023, I've been building custom web solutions for entrepreneurs and businesses. My core stack includes React, Next.js, TypeScript, and Node.js, with PostgreSQL and Supabase databases. I've built e-commerce stores, landing pages, progressive web apps, and complex systems integrations."
        : 'Desde 2023, he estado construyendo soluciones web a medida para emprendedores y negocios. Mi stack principal incluye React, Next.js, TypeScript y Node.js, con bases de datos PostgreSQL y Supabase. He desarrollado e-commerce, landing pages, aplicaciones web progresivas e integraciones de sistemas complejos.',
      tecnologias: ['React', 'Next.js', 'TypeScript', 'Node.js', 'PostgreSQL', 'Supabase', 'Tailwind CSS', 'Prisma ORM'],
    },
    {
      clave: 'tivit',
      titulo: <h3 className="site-title site-title--sm">Software Developer — Tivit Colombia</h3>,
      periodo: isEn ? 'May 2022 – Nov 2022' : 'May. 2022 – Nov. 2022',
      descripcion: isEn
        ? 'Worked as part of the engineering team on the development and maintenance of software applications, contributing to the full development cycle alongside senior developers.'
        : 'Participé en el equipo de ingeniería en el desarrollo y mantenimiento de aplicaciones de software, colaborando en el ciclo completo de desarrollo junto a desarrolladores senior.',
    },
    {
      clave: 'clientes-remotos',
      titulo: (
        <h3 className="site-title site-title--sm">
          {isEn ? 'Projects for Remote US Clients' : 'Proyectos para Clientes Remotos en USA'}
        </h3>
      ),
      descripcion: isEn
        ? "I've collaborated with international clients building scalable full stack solutions. Experienced in effective remote communication, Git version control, technical documentation in English, and delivering projects on agreed timelines. Familiar with agile methodologies and async workflows."
        : 'He colaborado con clientes internacionales desarrollando soluciones full stack escalables. Experiencia en comunicación remota efectiva, control de versiones con Git, documentación técnica en inglés y entrega de proyectos en plazos acordados. Familiarizado con metodologías ágiles y flujos de trabajo asíncronos.',
      tecnologias: ['Git', 'GitHub', 'Jira', 'Slack', 'Vercel', 'REST APIs', 'JWT Auth', 'Zod'],
    },
  ];

  const enlacesContacto: { href: string; texto: string; externo?: boolean }[] = [
    { href: '/blog', texto: isEn ? 'Technical Blog' : 'Blog Técnico' },
    { href: '/servicios', texto: isEn ? 'Services' : 'Servicios' },
    { href: '/calculadora', texto: isEn ? 'Calculator' : 'Calculadora' },
    { href: '/#projects', texto: isEn ? 'Projects' : 'Proyectos' },
    { href: OMAR_PROFILE.sameAs[0], texto: 'GitHub', externo: true },
    { href: OMAR_PROFILE.sameAs[1], texto: 'LinkedIn', externo: true },
  ];

  const LINEA = 'border-[color:var(--site-line)]';
  const MONO_FAINT = 'font-mono-label text-xs uppercase tracking-wider text-[color:var(--site-ink-faint)]';

  return (
    <SmoothScrollProvider>
    <div className="min-h-screen text-text-main flex flex-col selection:bg-primary/30">
      <JsonLd data={breadcrumbSchema} />
      <JsonLd data={buildProfilePageSchema({ isEn })} />

      <main className="flex-1 w-full min-w-0">

        {/* ===== CABECERA ===== */}
        <PageHeader
          before={
            <p className="site-chip mb-6">
              <MapPin size={12} aria-hidden="true" />
              Bogotá, Colombia
            </p>
          }
          title={
            <>
              Omar<br />
              <span className="text-[color:var(--site-accent-ink)]">Hernández Rey</span>
            </>
          }
          lead={
            <>
              <span className="block font-display text-[1.375rem] leading-snug text-text-main md:text-[1.75rem]">
                {isEn ? 'Software Engineer · Full Stack Web Developer' : 'Ingeniero de Software · Desarrollador Web Full Stack'}
              </span>
              <span className="mt-5 block">
                {isEn
                  ? "Full Stack Developer with 3+ years of experience building web solutions for businesses in Colombia and remote clients in the US. Specialized in React, Next.js, Node.js, and AI. Software Engineering student at Politécnico Grancolombiano."
                  : 'Desarrollador Full Stack con más de 3 años de experiencia construyendo soluciones web para negocios en Colombia y clientes remotos en USA. Especializado en React, Next.js, Node.js e Inteligencia Artificial. Ingeniero de Software en formación en el Politécnico Grancolombiano.'}
              </span>
            </>
          }
          meta={
            <div className="hidden w-72 text-left font-[family-name:var(--main-font-family)] lg:block">
              <p className="mb-2 text-sm font-semibold text-text-main">
                {isEn ? 'Available for new projects' : 'Disponible para nuevos proyectos'}
              </p>
              <dl className="site-spec">
                <div>
                  <dt>{isEn ? 'Experience' : 'Experiencia'}</dt>
                  <dd>{isEn ? '3+ years' : '3+ años'}</dd>
                </div>
                <div>
                  <dt>{isEn ? 'Education' : 'Educación'}</dt>
                  <dd>{isEn ? 'Software Eng. (2026)' : 'Ing. Software (2026)'}</dd>
                </div>
                <div>
                  <dt>{isEn ? 'Zone' : 'Zona'}</dt>
                  <dd>{isEn ? 'CO · Remote US' : 'CO · Remoto USA'}</dd>
                </div>
              </dl>
            </div>
          }
        >
          <Link href="/servicios" className="site-btn site-btn--primary w-full sm:w-auto">
            {isEn ? 'View Services' : 'Ver Servicios'}
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link href="/#projects" className="site-btn site-btn--ghost w-full sm:w-auto">
            {isEn ? 'View Projects' : 'Ver Proyectos'}
          </Link>
        </PageHeader>

        {/* ===== EXPERIENCIA ===== */}
        <section id="experiencia" className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? '3+ Years of Experience' : '3+ Años de Experiencia'}
                title={isEn ? 'Professional Experience' : 'Experiencia Profesional'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ul className={`border-b ${LINEA}`}>
                {experiencia.map((puesto) => (
                  <li
                    key={puesto.clave}
                    className={`grid gap-4 border-t ${LINEA} py-8 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)] lg:py-10`}
                  >
                    <div className="lg:col-span-5">
                      {puesto.titulo}
                      {puesto.periodo ? <p className={`mt-3 ${MONO_FAINT}`}>{puesto.periodo}</p> : null}
                    </div>
                    <div className="lg:col-span-7">
                      <p className="site-prose">{puesto.descripcion}</p>
                      {puesto.tecnologias ? (
                        <ul className="mt-5 flex flex-wrap gap-2">
                          {puesto.tecnologias.map((tech) => (
                            <li key={tech} className="site-chip">{tech}</li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== EDUCACIÓN ===== */}
        <section id="educacion" className="site-section site-section--band">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? 'Academic Background' : 'Formación Académica'}
                title={isEn ? 'Education' : 'Educación'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ul className={`border-b ${LINEA}`}>
                {educationData.map((edu) => (
                  <li
                    key={`${edu.category}-${edu.title}`}
                    className={`grid gap-4 border-t ${LINEA} py-8 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)] lg:py-10`}
                  >
                    <div className="space-y-1.5 lg:col-span-4">
                      <p className={MONO_FAINT}>{edu.category}</p>
                      <p className={MONO_FAINT}>{edu.duration}</p>
                    </div>
                    <div className="lg:col-span-8">
                      <h3 className="site-title site-title--sm">{edu.title}</h3>
                      <p className="mt-2 font-mono text-sm text-[color:var(--site-ink-soft)]">{edu.institution}</p>
                      <p className="site-prose mt-4">{edu.description}</p>
                      {edu.certificate ? (
                        <Link
                          href={edu.certificate}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="site-link mt-2 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold"
                        >
                          {isEn ? 'View certificate' : 'Ver certificado'}
                          <ExternalLink size={12} aria-hidden="true" />
                        </Link>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
              <p className="site-prose mt-8">
                {isEn
                  ? <>Courses and certifications completed with SENA, IBM SkillsBuild, and other platforms.{' '}</>
                  : <>Cursos y certificaciones completados con SENA, IBM SkillsBuild y otras plataformas.{' '}</>}
                <Link href="/#education" className="site-link py-3 font-semibold">
                  {isEn ? 'View all certificates' : 'Ver todos los certificados'}
                </Link>
              </p>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== TECNOLOGÍAS ===== */}
        <section id="tecnologias" className="site-section">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? 'Core Stack' : 'Stack Principal'}
                title={isEn ? 'Core Technologies' : 'Tecnologías Principales'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ul className={`grid grid-cols-1 gap-x-12 border-b ${LINEA} lg:grid-cols-2`}>
                {coreSkills.map((skill) => {
                  const valor = porcentajeNumerico(skill.percentage);
                  return (
                    <li key={skill.name} className={`border-t ${LINEA} py-5`}>
                      <div className="flex items-baseline justify-between gap-4">
                        <h3 className="text-base font-semibold text-text-main">{skill.name}</h3>
                        <span className="shrink-0 text-xl font-bold tabular-nums text-text-main">{skill.percentage}</span>
                      </div>
                      <p className="mt-2 text-sm leading-relaxed text-[color:var(--site-ink-soft)]">{skill.description}</p>
                      <div
                        role="progressbar"
                        aria-label={skill.name}
                        aria-valuenow={valor}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        className="mt-3 h-0.5 w-full bg-[color:var(--site-line)]"
                      >
                        <div className="h-full bg-primary" style={{ width: `${valor}%` }} />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <ul className="mt-8 flex flex-wrap gap-2">
                {OMAR_PROFILE.knowsAbout.map((tech) => (
                  <li key={tech} className="site-chip">{tech}</li>
                ))}
              </ul>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== PROYECTOS ===== */}
        <section id="proyectos" className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? 'Featured Projects' : 'Proyectos Destacados'}
                title={isEn ? 'Projects' : 'Proyectos'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ul className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {projects.map((project, i) => {
                  const destacado = i === 0;
                  return (
                    <li
                      key={project.repository}
                      className={`site-card site-card--interactive p-6 md:p-8 ${destacado ? 'lg:col-span-2 lg:grid lg:grid-cols-2 lg:gap-x-12' : 'flex flex-col'}`}
                    >
                      <div>
                        <h3 className="site-title site-title--sm">{project.title}</h3>
                        <ul className="mt-5 flex flex-wrap gap-2">
                          {project.technologies.map((tech) => (
                            <li key={tech} className="site-chip">{tech}</li>
                          ))}
                        </ul>
                      </div>
                      <div className={`${destacado ? 'mt-6 lg:mt-0' : 'mt-6 flex flex-1 flex-col'}`}>
                        <p className="site-prose">{project.description}</p>
                        <div className={`flex flex-col gap-3 sm:flex-row ${destacado ? 'mt-6' : 'mt-auto pt-6'}`}>
                          <Link
                            href={project.demo}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="site-btn site-btn--primary"
                          >
                            {isEn ? 'View Demo' : 'Ver Demo'}
                            <ExternalLink size={14} aria-hidden="true" />
                          </Link>
                          <Link
                            href={project.repository}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="site-btn site-btn--ghost"
                          >
                            {isEn ? 'Source Code' : 'Código Fuente'}
                            <ExternalLink size={14} aria-hidden="true" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="mt-8">
                <Link href="/#projects" className="site-btn site-btn--ghost w-full sm:w-auto">
                  {isEn ? 'View all projects' : 'Ver todos los proyectos'}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== SERVICIOS ===== */}
        <section id="servicios" className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? 'Services' : 'Servicios'}
                title={isEn ? 'What I Can Do For You' : 'Lo Que Puedo Hacer Por Ti'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ul className={`border-b ${LINEA}`}>
                {services.map((service, i) => (
                  <li
                    key={service.href}
                    className={`grid gap-3 border-t ${LINEA} py-6 lg:grid-cols-12 lg:items-start lg:gap-x-[var(--grid-gutter)]`}
                  >
                    <div className="flex items-center gap-4 lg:col-span-4">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-field border border-[color:var(--site-line-strong)] text-[color:var(--site-ink-soft)]">
                        {service.icon}
                      </span>
                      <h3 id={`sobre-mi-servicio-${i}`} className="site-title site-title--sm">{service.name}</h3>
                    </div>
                    <p className="text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)] lg:col-span-5">
                      {service.description}
                    </p>
                    <div className="lg:col-span-3 lg:text-right">
                      <Link
                        id={`sobre-mi-servicio-${i}-enlace`}
                        href={service.href}
                        aria-labelledby={`sobre-mi-servicio-${i}-enlace sobre-mi-servicio-${i}`}
                        className="site-link inline-flex min-h-11 items-center gap-1 text-sm font-semibold"
                      >
                        {isEn ? 'Learn more' : 'Ver más'}
                        <ArrowRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
              <div className="mt-8">
                <Link href="/servicios" className="site-btn site-btn--ghost w-full sm:w-auto">
                  {isEn ? 'View all services' : 'Ver todos los servicios'}
                  <ArrowRight size={18} aria-hidden="true" />
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== TRAYECTORIA ===== */}
        <section id="trayectoria" className="site-section site-section--rule">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <SectionHeading
                kicker={isEn ? 'Journey' : 'Trayectoria'}
                title={isEn ? 'My Path in Development' : 'Mi Camino en el Desarrollo'}
              />
            </ScrollReveal>
            <ScrollReveal y={12}>
              <ol className="ml-[3px] border-l border-[color:var(--site-line-strong)]">
                {timeline.map((event) => (
                  <li key={`${event.year}-${event.title}`} className="relative pb-10 pl-6 last:pb-0 md:pl-8">
                    <span
                      aria-hidden="true"
                      className="absolute -left-[4px] top-[0.4rem] h-[7px] w-[7px] rounded-full bg-primary"
                    />
                    <p className={MONO_FAINT}>{event.year}</p>
                    <h3 className="site-title site-title--sm mt-2">{event.title}</h3>
                    <p className="site-prose mt-3">{event.description}</p>
                  </li>
                ))}
              </ol>
            </ScrollReveal>
          </div>
        </section>

        {/* ===== CONTACTO ===== */}
        <section id="contacto" className="site-section site-section--band">
          <div className="site-wrap">
            <ScrollReveal y={16}>
              <div className="grid gap-10 lg:grid-cols-12 lg:gap-x-[var(--grid-gutter)]">
                <div className="lg:col-span-7">
                  <SectionHeading
                    className="!mb-8"
                    title={isEn ? "Let's Work Together?" : '¿Trabajamos Juntos?'}
                    lead={
                      isEn
                        ? "If you have a project in mind, need a developer for your team, or want to automate your business, let's talk. I respond within 24 hours."
                        : 'Si tienes un proyecto en mente, necesitas un desarrollador para tu equipo o quieres automatizar tu negocio, hablemos. Respondo en menos de 24 horas.'
                    }
                  />
                  <div className="flex flex-col gap-3 sm:flex-row">
                    <Link href="/#contact" className="site-btn site-btn--primary site-btn--lg">
                      {isEn ? 'Contact Me' : 'Contáctame'}
                    </Link>
                    <Link href="/calculadora" className="site-btn site-btn--ghost site-btn--lg">
                      {isEn ? 'Calculate budget' : 'Calcular presupuesto'}
                      <ArrowRight size={18} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
                <div className="lg:col-span-5">
                  <ul className={`border-b ${LINEA} text-[0.9375rem]`}>
                    <li className={`border-t ${LINEA}`}>
                      <a href={`tel:${OMAR_PROFILE.telephone}`} className="site-link inline-flex min-h-11 items-center">
                        {OMAR_PROFILE.telephone}
                      </a>
                    </li>
                    <li className={`border-t ${LINEA}`}>
                      <a href="mailto:contacto@omarhernandezrey.com" className="site-link inline-flex min-h-11 items-center [overflow-wrap:anywhere]">
                        contacto@omarhernandezrey.com
                      </a>
                    </li>
                    <li className={`flex min-h-11 items-center border-t ${LINEA} text-[color:var(--site-ink-soft)]`}>
                      {OMAR_PROFILE.addressLocality}, {OMAR_PROFILE.addressCountry}
                    </li>
                  </ul>
                  <ul className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm">
                    {enlacesContacto.map((enlace) => (
                      <li key={enlace.texto}>
                        {enlace.externo ? (
                          <a href={enlace.href} target="_blank" rel="noopener noreferrer" className="site-link inline-flex min-h-11 items-center">
                            {enlace.texto}
                          </a>
                        ) : (
                          <Link href={enlace.href} className="site-link inline-flex min-h-11 items-center">
                            {enlace.texto}
                          </Link>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </ScrollReveal>
          </div>
        </section>

      </main>

      <Footer />
    </div>
    </SmoothScrollProvider>
  );
}
