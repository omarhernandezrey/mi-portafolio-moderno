/**
 * Generación pura de `/llms.txt` y `/llms-full.txt` (formato llmstxt.org).
 *
 * Recibe los datos ya cargados y devuelve texto: sin disco, sin red, sin env.
 * Las frases de armazón van en inglés; los campos de datos van tal cual
 * existen (versión en inglés si la hay, si no la original).
 */

export interface LlmsProfile {
  name: string;
  jobTitle: string;
  description: string;
  addressLocality: string;
  addressCountry: string;
  sameAs: readonly string[];
  knowsAbout: readonly string[];
}

export interface LlmsService {
  id: string;
  name: string;
  nameEn?: string;
  priceRange: string;
  priceRangeUsd?: string;
  deliveryTime: string;
  deliveryTimeEn?: string;
  benefits: string[];
  benefitsEn?: string[];
}

export interface LlmsPost {
  title: string;
  slug: string;
  lang?: 'es' | 'en';
  description: string;
  date: string;
  tags: string[];
}

export interface LlmsProject {
  title: { es: string; en: string };
  description: { es: string; en: string };
  technologies: string[];
  repository: string;
  demo: string;
}

export interface LlmsData {
  /** Origen absoluto, sin barra final. */
  siteUrl: string;
  profile: LlmsProfile;
  services: LlmsService[];
  posts: LlmsPost[];
  projects: LlmsProject[];
}

/** Una sola línea, sin saltos que rompan la lista Markdown. */
const linea = (s: string): string => s.replace(/\s+/g, ' ').trim();
/** Texto de enlace: los corchetes romperían el Markdown. */
const etiqueta = (s: string): string => linea(s).replace(/[[\]]/g, '');
const esUrl = (s: string): boolean => /^https?:\/\/\S+$/.test(s);

function nombreDeRed(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

function urlPost(base: string, p: LlmsPost): string {
  return p.lang === 'en' ? `${base}/en/blog/${p.slug}` : `${base}/blog/${p.slug}`;
}

function construir(d: LlmsData, completo: boolean): string {
  const base = d.siteUrl.replace(/\/+$/, '');
  const p = d.profile;
  const out: string[] = [];

  out.push(`# ${linea(p.name)}`, '');
  out.push(
    `> ${linea(p.jobTitle)} based in ${linea(p.addressLocality)}, ${linea(p.addressCountry)}. ${linea(p.description)}`,
    '',
  );

  // About
  out.push('## About', '');
  out.push(`- [About page (Spanish)](${base}/sobre-mi)`);
  out.push(`- [About page (English)](${base}/en/sobre-mi)`);
  for (const url of p.sameAs.filter(esUrl)) out.push(`- [${etiqueta(nombreDeRed(url))}](${url})`);
  if (p.knowsAbout.length > 0) out.push('', `Knows about: ${p.knowsAbout.map(linea).join(', ')}.`);
  out.push('');

  // Projects
  if (d.projects.length > 0) {
    out.push('## Projects', '');
    for (const pr of d.projects) {
      const titulo = etiqueta(pr.title.en || pr.title.es);
      const desc = linea(pr.description.en || pr.description.es);
      const enlace = esUrl(pr.demo) ? pr.demo : esUrl(pr.repository) ? pr.repository : null;
      out.push(enlace ? `- [${titulo}](${enlace}): ${desc}` : `- ${titulo}: ${desc}`);
      if (completo) {
        if (pr.technologies.length > 0) out.push(`  - Stack: ${pr.technologies.map(linea).join(', ')}`);
        if (esUrl(pr.repository) && pr.repository !== enlace) out.push(`  - Repository: ${pr.repository}`);
      }
    }
    out.push('');
  }

  // Services
  if (d.services.length > 0) {
    out.push('## Services', '');
    for (const s of d.services) {
      const precios = [s.priceRange, s.priceRangeUsd].filter(Boolean).map((x) => linea(x as string)).join(' | ');
      out.push(`- [${etiqueta(s.nameEn ?? s.name)}](${base}/servicios/${s.id}): ${precios}`);
      if (completo) {
        out.push(`  - Delivery: ${linea(s.deliveryTimeEn ?? s.deliveryTime)}`);
        for (const b of s.benefitsEn ?? s.benefits) out.push(`  - ${linea(b)}`);
      }
    }
    out.push('');
  }

  // Blog
  if (d.posts.length > 0) {
    out.push('## Blog', '');
    for (const post of d.posts) {
      const extra = completo
        ? ` (${post.lang === 'en' ? 'en' : 'es'}, ${post.date}${post.tags.length ? `; tags: ${post.tags.map(linea).join(', ')}` : ''})`
        : '';
      out.push(`- [${etiqueta(post.title)}](${urlPost(base, post)}): ${linea(post.description)}${extra}`);
    }
    out.push('');
  }

  // Optional
  out.push('## Optional', '');
  out.push(`- [Sitemap](${base}/sitemap.xml)`);
  out.push(`- [RSS feed](${base}/feed.xml)`);
  out.push('');

  return out.join('\n');
}

export function buildLlmsTxt(d: LlmsData): string {
  return construir(d, false);
}

export function buildLlmsFullTxt(d: LlmsData): string {
  return construir(d, true);
}
