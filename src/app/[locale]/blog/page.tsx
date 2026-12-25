import React from 'react';
import { buildMetadata } from '@/lib/seo';
import { Metadata } from 'next';
import { Link } from '@/i18n/navigation';
import { getAllPosts } from '@/lib/blog';
import { ArrowUpRight } from 'lucide-react';
import Footer from '@/components/shared/Footer';
import JsonLd from '@/components/seo/JsonLd';
import { breadcrumbList } from '@/lib/schemas';
import BlogNewsletterCTA from '@/components/blog/BlogNewsletterCTA';
import BlogArchive from '@/components/blog/BlogArchive';
import ScrollReveal from '@/components/shared/ScrollReveal';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';

type Props = {
  params: Promise<{ locale: string }>;
};

const BASE_URL = 'https://omarhernandezrey.com';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'Web Development & SEO Blog | Omar Hernández Rey',
          description: 'Technical articles on web development with React and Next.js, SEO, and digital strategy for entrepreneurs in Colombia and LATAM.',
          path: '/blog',
          locale: 'en',
          ogSubtitle: 'Web Development & Digital Strategy',
          keywords: [
            'web development blog colombia',
            'react next.js tutorial',
            'technical seo colombia',
            'digital strategy entrepreneurs',
          ],
        }
      : {
          title: 'Blog de Desarrollo Web y SEO | Omar Hernández Rey',
          description: 'Artículos técnicos sobre desarrollo web con React y Next.js, SEO y estrategia digital para emprendedores en Colombia y LATAM.',
          path: '/blog',
          locale: 'es',
          ogSubtitle: 'Desarrollo Web y Estrategia Digital',
          keywords: [
            'blog desarrollo web colombia',
            'tutorial react next.js',
            'seo tecnico colombia',
            'estrategia digital emprendedores',
            'programacion web colombia',
          ],
        }
  );
}

export default async function BlogPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';
  const allPosts = await getAllPosts();
  // Cada idioma solo lista su propio contenido — evita mezclar ES/EN en
  // una página que hreflang le promete a Google como monolingüe.
  const posts = allPosts.filter((post) => (isEn ? post.lang === 'en' : post.lang === 'es' || !post.lang));
  const base = isEn ? `${BASE_URL}/en` : BASE_URL;

  const totalWords = posts.reduce((total, post) => total + (post.wordCount ?? 0), 0);
  const averageReadingTime = posts.length
    ? Math.round(posts.reduce((total, post) => total + (post.readingTime ?? 5), 0) / posts.length)
    : 0;
  const latestDate = posts[0]?.date;
  const latestLabel = latestDate
    ? new Date(`${latestDate}T12:00:00`).toLocaleDateString(isEn ? 'en-US' : 'es-CO', {
        month: 'long',
        year: 'numeric',
      })
    : '';
  const wordCountLabel = new Intl.NumberFormat(isEn ? 'en-US' : 'es-CO').format(totalWords);

  const blogSchema = {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    '@id': `${base}/blog#blog`,
    name: 'The Engineering Journal — Omar Hernández Rey',
    description: isEn
      ? 'Technical essays on web development, SEO, and digital business for companies and founders in Colombia and LATAM.'
      : 'Ensayos técnicos sobre desarrollo web, SEO y negocio digital para empresas y fundadores en Colombia y LATAM.',
    url: `${base}/blog`,
    inLanguage: isEn ? 'en' : 'es',
    publisher: { '@id': `${BASE_URL}/#organization` },
    author: { '@id': `${BASE_URL}/#person` },
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.seoTitle ?? post.title,
      description: post.description,
      datePublished: post.date,
      dateModified: post.updated ?? post.date,
      url: `${base}/blog/${post.slug}`,
      keywords: post.tags.join(', '),
      wordCount: post.wordCount,
      timeRequired: `PT${post.readingTime ?? 5}M`,
      inLanguage: isEn ? 'en' : 'es',
      author: {
        '@type': 'Person',
        '@id': `${BASE_URL}/#person`,
        name: post.author,
      },
      image: `${BASE_URL}/api/og?title=${encodeURIComponent(post.title)}&subtitle=${encodeURIComponent(
        isEn ? 'Omar Hernández Rey · Blog' : 'Blog · Omar Hernández Rey',
      )}`,
    })),
  };

  return (
    <SmoothScrollProvider>
      <div className="min-h-screen bg-background text-text-main flex flex-col selection:bg-primary">
        <JsonLd
          data={breadcrumbList([
            { name: isEn ? 'Home' : 'Inicio', path: '' },
            { name: 'Blog', path: '/blog' },
          ])}
        />
        <JsonLd data={blogSchema} />

        <main className="site-wrap min-w-0 flex-1 pb-24 pt-24 md:pt-32 space-y-16 md:space-y-24">
          <header className="border-b border-[color:var(--site-line)] pb-12 md:pb-14">
            <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-8">
                <ScrollReveal immediate y={14}>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                    <span className="site-kicker">The Engineering Journal</span>
                    <span className="hidden h-px w-10 bg-[color:var(--site-line-strong)] sm:block" aria-hidden="true" />
                    <span>Vol. 01 — {latestDate?.slice(0, 4) ?? '2026'}</span>
                    <span className="hidden h-px w-10 bg-[color:var(--site-line-strong)] sm:block" aria-hidden="true" />
                    <span>Bogotá · CO</span>
                  </div>
                </ScrollReveal>

                <ScrollReveal immediate delay={0.08}>
                  <h1 className="mt-6 text-balance font-display text-[clamp(2.75rem,1.6rem+5.6vw,6rem)] font-medium italic leading-[0.95] tracking-tight text-text-main">
                    {isEn ? (
                      <>
                        Code, judgment{' '}
                        <br />&amp; <span className="text-[color:var(--site-accent-ink)]">strategy</span>.
                      </>
                    ) : (
                      <>
                        Código, criterio{' '}
                        <br />y <span className="text-[color:var(--site-accent-ink)]">estrategia</span>.
                      </>
                    )}
                  </h1>
                </ScrollReveal>

                <ScrollReveal immediate delay={0.16}>
                  <p className="site-lead mt-8">
                    {isEn
                      ? 'Technical essays and field notes on web development, SEO, and digital business. What I learn building real products for companies and founders in Colombia and beyond.'
                      : 'Ensayos técnicos y notas de campo sobre desarrollo web, SEO y negocio digital. Lo que aprendo construyendo productos reales para empresas y fundadores en Colombia y el exterior.'}
                  </p>
                </ScrollReveal>

                <ScrollReveal immediate delay={0.24}>
                  <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-[color:var(--site-line)] pt-6 sm:grid-cols-4">
                    <div className="flex flex-col-reverse gap-1">
                      <dt className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        {isEn ? 'Essays' : 'Ensayos'}
                      </dt>
                      <dd className="font-display text-3xl font-medium italic text-text-main">
                        {posts.length.toString().padStart(2, '0')}
                      </dd>
                    </div>
                    <div className="flex flex-col-reverse gap-1">
                      <dt className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        {isEn ? 'Words' : 'Palabras'}
                      </dt>
                      <dd className="font-display text-3xl font-medium italic text-text-main">
                        {wordCountLabel}
                      </dd>
                    </div>
                    <div className="flex flex-col-reverse gap-1">
                      <dt className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        {isEn ? 'Avg. read' : 'Lectura media'}
                      </dt>
                      <dd className="font-display text-3xl font-medium italic text-text-main">
                        {averageReadingTime} min
                      </dd>
                    </div>
                    <div className="flex flex-col-reverse gap-1">
                      <dt className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        {isEn ? 'Last update' : 'Última actualización'}
                      </dt>
                      <dd className="font-display text-xl font-medium italic leading-tight text-text-main sm:text-2xl">
                        {latestLabel}
                      </dd>
                    </div>
                  </dl>
                </ScrollReveal>
              </div>

              <aside className="min-w-0 space-y-4 lg:col-span-4 lg:border-l lg:border-[color:var(--site-line)] lg:pl-8">
                <ScrollReveal immediate delay={0.2}>
                  <div className="site-card p-6 sm:p-7">
                    <div className="flex items-center gap-4">
                      <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-card border border-[color:var(--site-line-strong)] font-display text-2xl font-medium italic text-[color:var(--site-accent-ink)]">
                        OH
                      </div>
                      <div className="min-w-0">
                        <p className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                          {isEn ? 'Written by' : 'Escrito por'}
                        </p>
                        <p className="mt-1 font-display text-xl font-medium italic text-text-main">
                          Omar Hernández Rey
                        </p>
                        <p className="mt-0.5 text-sm text-[color:var(--site-ink-faint)]">
                          Full Stack Developer · Bogotá
                        </p>
                      </div>
                    </div>

                    <p className="mt-6 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                      {isEn
                        ? 'I write to make technical decisions easier for founders and teams: real prices, real trade-offs, and code that ships.'
                        : 'Escribo para que fundadores y equipos tomen mejores decisiones técnicas: precios reales, trade-offs reales y código que llega a producción.'}
                    </p>

                    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-[color:var(--site-line)] pt-3">
                      <span className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        {isEn ? 'Available for projects' : 'Disponible para proyectos'}
                      </span>
                      <Link
                        href="/sobre-mi"
                        className="site-link inline-flex min-h-11 items-center gap-1.5 font-mono-label text-xs tracking-[0.14em]"
                      >
                        {isEn ? 'About' : 'Sobre mí'}
                        <ArrowUpRight size={12} aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </ScrollReveal>

                <ScrollReveal immediate delay={0.28}>
                  <div className="site-card site-card--flat p-6 sm:p-7">
                    <div className="flex items-center justify-between">
                      <p className="site-kicker">{isEn ? 'In this issue' : 'En este número'}</p>
                      <span className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                        01—{posts.length.toString().padStart(2, '0')}
                      </span>
                    </div>
                    <div className="mt-3 divide-y divide-[color:var(--site-line)]">
                      {posts.slice(0, 3).map((post, index) => (
                        <Link
                          key={post.slug}
                          href={`/blog/${post.slug}`}
                          className="group flex min-h-11 items-start gap-3 py-3 first:pt-2 last:pb-2"
                        >
                          <span className="mt-0.5 font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className="line-clamp-2 flex-1 text-sm font-semibold leading-snug text-[color:var(--site-ink-soft)] transition-colors group-hover:text-text-main">
                            {post.title}
                          </span>
                          <ArrowUpRight
                            size={12}
                            aria-hidden="true"
                            className="mt-1 shrink-0 text-[color:var(--site-ink-faint)] transition-colors group-hover:text-[color:var(--site-accent-ink)]"
                          />
                        </Link>
                      ))}
                    </div>
                  </div>
                </ScrollReveal>
              </aside>
            </div>
          </header>

          <BlogArchive posts={posts} locale={isEn ? 'en' : 'es'} />

          <BlogNewsletterCTA />
        </main>

        <Footer />
      </div>
    </SmoothScrollProvider>
  );
}
