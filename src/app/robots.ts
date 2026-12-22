import { MetadataRoute } from 'next';

const BASE_URL = 'https://omarhernandezrey.com';
const PRIVATE: string[] = ['/admin/', '/api/', '/onboarding/', '/proposal/', '/auth/'];
// La imagen Open Graph de todas las páginas se sirve desde /api/og: los
// rastreadores sociales (LinkedIn, X, Facebook) deben poder leerla aunque /api/ esté bloqueado.
const PERMITIDO_EN_API = '/api/og';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: '*', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'Googlebot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'Google-Extended', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'GPTBot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'PerplexityBot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'ClaudeBot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'anthropic-ai', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'Amazonbot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'Applebot', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'cohere-ai', allow: ['/', PERMITIDO_EN_API], disallow: PRIVATE },
      { userAgent: 'AhrefsBot', disallow: ['/'] },
      { userAgent: 'SemrushBot', disallow: ['/'] },
      { userAgent: 'DotBot', disallow: ['/'] },
      { userAgent: 'MJ12bot', disallow: ['/'] },
      { userAgent: 'BLEXBot', disallow: ['/'] },
    ],
    sitemap: [`${BASE_URL}/sitemap.xml`],
    host: BASE_URL,
  };
}
