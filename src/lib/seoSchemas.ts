/**
 * Constructores puros de JSON-LD (sin acceso a env, cookies ni disco), para
 * poder probarlos. Las páginas solo los llaman.
 */
import type { PostMetadata } from '@/lib/blog';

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
