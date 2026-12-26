import React from 'react';
import { Metadata } from 'next';
import { buildMetadata, SITE_URL } from '@/lib/seo';
import { getFeedPosts } from '@/lib/feed';
import JsonLd from '@/components/seo/JsonLd';
import FeedList from '@/components/feed/FeedList';
import PageHeader from '@/components/shared/PageHeader';
import Footer from '@/components/shared/Footer';
import SmoothScrollProvider from '@/components/shared/SmoothScrollProvider';

type Props = {
  params: Promise<{ locale: string }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = await params;
  const isEn = locale === 'en';

  return buildMetadata(
    isEn
      ? {
          title: 'Community | Omar Hernández Rey',
          description: 'Follow updates on courses, skills, and projects — and join the conversation. Open community feed, no account needed to comment.',
          path: '/comunidad',
          locale: 'en',
          ogSubtitle: 'Community Feed',
          keywords: ['omar hernandez rey community', 'web developer updates', 'developer feed'],
        }
      : {
          title: 'Comunidad | Omar Hernández Rey',
          description: 'Sigue mis actualizaciones de cursos, skills y proyectos — y únete a la conversación. Feed de comunidad abierto, sin cuenta para comentar.',
          path: '/comunidad',
          locale: 'es',
          ogSubtitle: 'Feed de Comunidad',
          keywords: ['comunidad omar hernandez rey', 'actualizaciones desarrollador web', 'feed desarrollador'],
        }
  );
}

export default async function ComunidadPage({ params }: Props) {
  const { locale } = await params;
  const isEn = locale === 'en';
  const lang = isEn ? 'en' : 'es';
  const path = isEn ? `${SITE_URL}/en/comunidad` : `${SITE_URL}/comunidad`;

  const { posts, hasMore } = await getFeedPosts({ page: 1, limit: 10, lang });

  const collectionSchema = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': path,
    url: path,
    name: isEn ? 'Community' : 'Comunidad',
    description: isEn
      ? 'Community feed with updates on courses, skills, projects, and open discussion.'
      : 'Feed de comunidad con actualizaciones de cursos, skills, proyectos y discusión abierta.',
    inLanguage: lang,
    isPartOf: { '@id': `${SITE_URL}/#website` },
    mainEntity: {
      '@type': 'ItemList',
      itemListElement: posts.map((post, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${path}/${post.id}`,
        name: post.title ?? post.body.slice(0, 60),
      })),
    },
  };

  return (
    <SmoothScrollProvider>
      <JsonLd data={collectionSchema} />

      <PageHeader
        title={isEn ? 'Community' : 'Comunidad'}
        lead={
          isEn
            ? 'Course completions, new skills, projects, and job applications — plus your own comments and posts.'
            : 'Cursos completados, nuevas skills, proyectos y postulaciones laborales — más tus propios comentarios y publicaciones.'
        }
      />

      <section className="site-section site-section--tight">
        <div className="site-wrap site-wrap--text">
          <FeedList initialPosts={posts} initialHasMore={hasMore} />
        </div>
      </section>

      <Footer />
    </SmoothScrollProvider>
  );
}
