import { buildCityServiceSchema, buildBlogPostingSchema } from '@/lib/seoSchemas';
import { ciudades } from '@/data/ciudades';

const BASE = 'https://omarhernandezrey.com';

function ciudadDe(pais: string) {
  const c = ciudades.find((x) => x.country === pais);
  if (!c) throw new Error(`sin ciudad de ${pais}`);
  return c;
}

describe('JSON-LD Service de landing servicio×ciudad', () => {
  const casos = [
    { pais: 'Colombia', codigo: 'CO' },
    { pais: 'United States', codigo: 'US' },
  ];

  it.each(casos)('ciudad de $pais: es Service y no afirma local físico', ({ pais, codigo }) => {
    const ciudad = ciudadDe(pais);
    const s = buildCityServiceSchema({
      base: BASE,
      servicioId: 'desarrollo-web',
      ciudad,
      serviceName: 'Desarrollo web',
      description: 'Descripción de prueba',
      isEn: false,
      priceRange: '$1 – $2',
    }) as Record<string, unknown>;

    expect(s['@context']).toBe('https://schema.org');
    expect(s['@type']).toBe('Service');
    expect(s.name).toBe(`Omar Hernández Rey — Desarrollo web en ${ciudad.name}`);
    expect(s.url).toBe(`${BASE}/servicios/desarrollo-web/${ciudad.id}`);
    expect(s.serviceType).toBe('Desarrollo web');
    expect(s.provider).toEqual({ '@id': `${BASE}/#person` });
    expect(s.areaServed).toEqual({ '@type': 'City', name: ciudad.name, addressCountry: codigo });
    for (const k of ['address', 'geo', 'priceRange', 'telephone', 'openingHours']) {
      expect(s).not.toHaveProperty(k);
    }
  });

  it('en inglés usa el prefijo /en y USD', () => {
    const s = buildCityServiceSchema({
      base: `${BASE}/en`,
      servicioId: 'desarrollo-web',
      ciudad: ciudadDe('United States'),
      serviceName: 'Web development',
      description: 'd',
      isEn: true,
      priceRange: '$1,000 – $2,000',
    }) as { name: string; url: string; offers: { priceCurrency: string } };
    expect(s.name).toMatch(/^Omar Hernández Rey — Web development in \S/);
    expect(s.url.startsWith(`${BASE}/en/servicios/`)).toBe(true);
    expect(s.offers.priceCurrency).toBe('USD');
  });
});

interface BlogLd {
  '@type': string;
  headline: string;
  datePublished: string;
  dateModified: string;
  articleSection: string;
  inLanguage: string;
  url: string;
  author: { '@id': string };
  image: { url: string };
  mainEntityOfPage: { '@id': string };
}

describe('JSON-LD BlogPosting', () => {
  it('emite las propiedades clave', () => {
    const s = buildBlogPostingSchema({
      baseUrl: BASE,
      path: `${BASE}/blog/x`,
      ogImageUrl: `${BASE}/api/og?title=x`,
      topicLabel: 'Tema',
      isEnglish: false,
      post: {
        title: 'T', slug: 'x', date: '2026-01-01', updated: '2026-02-01', description: 'D',
        tags: ['a', 'b'], author: 'Omar', readingTime: 4, wordCount: 800,
      },
    }) as unknown as BlogLd;
    expect(s['@type']).toBe('BlogPosting');
    expect(s.headline).toBe('T');
    expect(s.datePublished).toBe('2026-01-01');
    expect(s.dateModified).toBe('2026-02-01');
    expect(s.author['@id']).toBe(`${BASE}/#person`);
    expect(s.image.url).toBe(`${BASE}/api/og?title=x`);
    expect(s.mainEntityOfPage['@id']).toBe(`${BASE}/blog/x`);
    expect(s.url).toBe(`${BASE}/blog/x`);
    expect(s.inLanguage).toBe('es');
  });

  it('dateModified cae a date y articleSection a la primera etiqueta', () => {
    const s = buildBlogPostingSchema({
      baseUrl: BASE, path: `${BASE}/en/blog/y`, ogImageUrl: 'i', isEnglish: true,
      post: { title: 'T', slug: 'y', date: '2026-01-01', description: 'D', tags: ['a'], author: 'Omar' },
    }) as unknown as BlogLd;
    expect(s.dateModified).toBe('2026-01-01');
    expect(s.articleSection).toBe('a');
    expect(s.inLanguage).toBe('en');
  });
});
