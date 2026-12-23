/**
 * Constructores puros de JSON-LD (sin acceso a env, cookies ni disco), para
 * poder probarlos. Las páginas solo los llaman.
 */
import type { PostMetadata } from '@/lib/blog';
import { OMAR_PROFILE } from '@/data/omarProfile';

const SITE = 'https://omarhernandezrey.com';

const CODIGO_PAIS: Record<string, string> = { Colombia: 'CO', 'United States': 'US' };

export interface CityServiceSchemaInput {
  /** Base con prefijo de idioma: `https://…` o `https://…/en`. */
  base: string;
  servicioId: string;
  ciudad: { id: string; name: string; country: string };
  serviceName: string;
  description: string;
  isEn: boolean;
  /** Rango de precio ya formateado para el mercado (COP o USD). */
  priceRange: string;
}

/**
 * `Service` con área de servicio. No es un `LocalBusiness`: no hay local
 * físico en estas ciudades, así que no se emiten address, geo, teléfono,
 * horario ni priceRange de negocio.
 */
export function buildCityServiceSchema(i: CityServiceSchemaInput) {
  const url = `${i.base}/servicios/${i.servicioId}/${i.ciudad.id}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': url,
    name: `Omar Hernández Rey — ${i.serviceName} ${i.isEn ? 'in' : 'en'} ${i.ciudad.name}`,
    url,
    description: i.description,
    serviceType: i.serviceName,
    areaServed: {
      '@type': 'City',
      name: i.ciudad.name,
      addressCountry: CODIGO_PAIS[i.ciudad.country] ?? i.ciudad.country,
    },
    provider: { '@id': `${SITE}/#person` },
    offers: {
      '@type': 'Offer',
      priceCurrency: i.isEn ? 'USD' : 'COP',
      description: i.priceRange,
    },
  };
}

export interface BlogPostingSchemaInput {
  baseUrl: string;
  /** URL absoluta del post. */
  path: string;
  ogImageUrl: string;
  topicLabel?: string;
  isEnglish: boolean;
  post: Pick<PostMetadata, 'title' | 'description' | 'tags' | 'date' | 'updated' | 'author' | 'readingTime' | 'wordCount' | 'slug'>;
}

/** BlogPosting de un post. Extraído sin cambios de la página. */
export function buildBlogPostingSchema({ baseUrl, path, ogImageUrl, topicLabel, isEnglish, post }: BlogPostingSchemaInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    '@id': path,
    headline: post.title,
    description: post.description,
    keywords: post.tags.join(', '),
    datePublished: post.date,
    dateModified: post.updated ?? post.date,
    wordCount: post.wordCount,
    timeRequired: `PT${post.readingTime}M`,
    inLanguage: isEnglish ? 'en' : 'es',
    articleSection: topicLabel ?? post.tags[0] ?? 'Desarrollo Web',
    author: {
      '@type': 'Person',
      '@id': `${baseUrl}/#person`,
      name: post.author ?? 'Omar Hernández Rey',
      url: baseUrl,
    },
    publisher: {
      '@type': 'Organization',
      '@id': `${baseUrl}/#organization`,
      name: 'Omar Hernández Rey',
      logo: { '@type': 'ImageObject', url: `${baseUrl}/favicon.png` },
    },
    image: { '@type': 'ImageObject', url: ogImageUrl, width: 1200, height: 630 },
    url: path,
    mainEntityOfPage: { '@type': 'WebPage', '@id': path },
    isPartOf: { '@id': `${baseUrl}/#website` },
    speakable: {
      '@type': 'SpeakableSpecification',
      cssSelector: ['article h1', 'article h2', 'article p:first-of-type'],
    },
    about: post.tags.map((tag) => ({ '@type': 'Thing', name: tag })),
  };
}

/** Identificador único del catálogo de servicios (igual en todos los idiomas). */
export const SERVICE_CATALOG_ID = `${SITE}/servicios#service-catalog`;

/** Grafo global del root layout: WebSite + Person + Organization. */
export function buildSiteGraph() {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${SITE}/#website`,
        url: SITE,
        name: 'Omar Hernández Rey',
        description:
          'Portafolio de Omar Hernández Rey, Ingeniero de Software Full Stack: proyectos, servicios de desarrollo web y blog.',
        publisher: { '@id': `${SITE}/#organization` },
        inLanguage: ['es', 'en'],
      },
      {
        '@type': 'Person',
        '@id': `${SITE}/#person`,
        name: OMAR_PROFILE.name,
        url: OMAR_PROFILE.url,
        image: OMAR_PROFILE.image,
        sameAs: OMAR_PROFILE.sameAs,
        jobTitle: OMAR_PROFILE.jobTitle,
        worksFor: { '@type': 'Organization', '@id': `${SITE}/#organization` },
        description: OMAR_PROFILE.description,
        knowsAbout: OMAR_PROFILE.knowsAbout,
        address: {
          '@type': 'PostalAddress',
          addressLocality: OMAR_PROFILE.addressLocality,
          addressCountry: OMAR_PROFILE.addressCountry,
        },
      },
      {
        '@type': 'Organization',
        '@id': `${SITE}/#organization`,
        name: 'Omar Hernández Rey — Desarrollo Web Full Stack',
        url: SITE,
        logo: {
          '@type': 'ImageObject',
          url: `${SITE}/portfolio-preview.jpg`,
          width: 1200,
          height: 630,
        },
        founder: { '@type': 'Person', '@id': `${SITE}/#person` },
        sameAs: OMAR_PROFILE.sameAs,
        contactPoint: {
          '@type': 'ContactPoint',
          telephone: OMAR_PROFILE.telephone,
          contactType: 'customer service',
          availableLanguage: ['Spanish', 'English'],
        },
        description:
          'Servicios profesionales de desarrollo web full stack, e-commerce y automatización para Colombia y LATAM.',
        areaServed: ['CO', 'US', 'MX', 'AR', 'CL', 'PE'],
      },
    ],
  };
}

/** `ProfilePage` de /sobre-mi; la persona reutiliza el `@id` global. */
export function buildProfilePageSchema({ isEn }: { isEn: boolean }) {
  const pageUrl = isEn ? `${SITE}/en/sobre-mi` : `${SITE}/sobre-mi`;
  return {
    '@context': 'https://schema.org',
    '@type': 'ProfilePage',
    '@id': `${pageUrl}#profilepage`,
    url: pageUrl,
    inLanguage: isEn ? 'en' : 'es',
    isPartOf: { '@id': `${SITE}/#website` },
    mainEntity: {
      '@type': 'Person',
      '@id': `${SITE}/#person`,
      name: OMAR_PROFILE.name,
      url: OMAR_PROFILE.url,
      image: OMAR_PROFILE.image,
      sameAs: OMAR_PROFILE.sameAs,
      jobTitle: OMAR_PROFILE.jobTitle,
      telephone: OMAR_PROFILE.telephone,
      description: OMAR_PROFILE.description,
      knowsAbout: OMAR_PROFILE.knowsAbout,
      alumniOf: [
        { '@type': 'CollegeOrUniversity', name: 'Politécnico Grancolombiano' },
        { '@type': 'EducationalOrganization', name: 'Servicio Nacional de Aprendizaje (SENA)' },
        { '@type': 'EducationalOrganization', name: 'Talento Tech Bogotá - Ministerio TIC' },
      ],
      address: {
        '@type': 'PostalAddress',
        addressLocality: OMAR_PROFILE.addressLocality,
        addressCountry: OMAR_PROFILE.addressCountry,
      },
    },
  };
}
