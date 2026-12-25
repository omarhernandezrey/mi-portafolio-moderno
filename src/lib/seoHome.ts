/**
 * Fuente única del texto SEO de la portada. La home (`generateMetadata`) y los
 * valores por defecto del root layout salen de aquí, para que no se desalineen.
 */
import { BRAND, ogImageUrl, type BuildMetadataOptions } from '@/lib/seo';

const SEO_ES = {
  title: 'Omar Hernández Rey | Ingeniero de Software Full Stack',
  description:
    'Ingeniero de Software Full Stack en Bogotá. Construyo aplicaciones web con React, Next.js, TypeScript y Node.js, en remoto para Colombia y EE. UU.',
  keywords: [
    'ingeniero de software colombia',
    'ingeniero de software bogotá',
    'ingeniero de software full stack',
    'desarrollador full stack colombia',
    'desarrollador web bogota',
    'software engineer colombia',
    'full stack developer colombia',
    'react developer colombia',
    'next.js developer colombia',
    'aplicaciones web colombia',
  ],
  ogSubtitle: 'Ingeniero de Software Full Stack',
};

const SEO_EN = {
  title: 'Omar Hernández Rey | Full Stack Software Engineer',
  description:
    'Full Stack Software Engineer in Bogotá, Colombia. I build web applications with React, Next.js, TypeScript and Node.js, remote for Colombia and the US.',
  keywords: [
    'software engineer colombia',
    'full stack software engineer',
    'software engineer bogota',
    'remote software engineer colombia',
    'full stack developer colombia',
    'react developer colombia',
    'next.js developer colombia',
    'typescript developer colombia',
  ],
  ogSubtitle: 'Full Stack Software Engineer',
};

/** Metadatos de la portada. Cualquier locale distinto de `en` cae en español. */
export function homeSeo(locale: string): BuildMetadataOptions {
  const isEn = locale === 'en';
  const t = isEn ? SEO_EN : SEO_ES;
  return {
    title: t.title,
    description: t.description,
    path: '',
    locale: isEn ? 'en' : 'es',
    keywords: t.keywords,
    image: ogImageUrl(BRAND, t.ogSubtitle),
  };
}

/** Valores por defecto (español) del root layout. */
export const LAYOUT_DEFAULTS = {
  title: SEO_ES.title,
  description: SEO_ES.description,
  keywords: SEO_ES.keywords,
  ogImage: ogImageUrl(BRAND, SEO_ES.ogSubtitle),
  ogImageAlt: `${BRAND} — ${SEO_ES.ogSubtitle}`,
};
