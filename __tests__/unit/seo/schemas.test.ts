import {
  buildCityServiceSchema,
  buildBlogPostingSchema,
  buildSiteGraph,
  buildProfilePageSchema,
  SERVICE_CATALOG_ID,
} from '@/lib/seoSchemas';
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

describe('buildSiteGraph (grafo global del layout)', () => {
  const graph = buildSiteGraph()['@graph'] as Array<Record<string, unknown>>;
  const de = (t: string) => graph.find((n) => n['@type'] === t) as Record<string, unknown>;

  it('contiene exactamente WebSite, Person y Organization', () => {
    expect(graph.map((n) => n['@type']).sort()).toEqual(['Organization', 'Person', 'WebSite']);
  });

  it('Person: id global, titular de ingeniero y sameAs https', () => {
    const p = de('Person');
    expect(p['@id']).toBe(`${BASE}/#person`);
    expect(p.name).toBe('Omar Hernández Rey');
    expect(p.url).toBe(BASE);
    expect(p.jobTitle).toBe('Software Engineer');
    const same = p.sameAs as string[];
    expect(same.length).toBeGreaterThan(0);
    for (const u of same) expect(u.startsWith('https://')).toBe(true);
  });

  it('no pierde lo que ya emitía el layout antes de mudarse a src/lib', () => {
    const p = de('Person');
    expect(p.worksFor).toEqual({ '@type': 'Organization', '@id': `${BASE}/#organization` });
    expect(p.description).toBeTruthy();
    expect((p.knowsAbout as string[]).length).toBeGreaterThan(0);
    expect(p.address).toEqual({ '@type': 'PostalAddress', addressLocality: 'Bogotá', addressCountry: 'CO' });
    const o = de('Organization');
    expect(o.founder).toEqual({ '@type': 'Person', '@id': `${BASE}/#person` });
    expect((o.contactPoint as { telephone?: string }).telephone).toBeTruthy();
    expect(o.areaServed).toEqual(['CO', 'US', 'MX', 'AR', 'CL', 'PE']);
    expect(de('WebSite').inLanguage).toEqual(['es', 'en']);
  });

  it('WebSite y Organization conservan sus campos', () => {
    const w = de('WebSite');
    expect(w.name).toBe('Omar Hernández Rey');
    expect(w.url).toBe(BASE);
    expect(w.publisher).toEqual({ '@id': `${BASE}/#organization` });
    const o = de('Organization');
    expect(o.name).toBeTruthy();
    expect(o.url).toBe(BASE);
    expect(o.logo).toBeTruthy();
  });
});

describe('buildProfilePageSchema (/sobre-mi)', () => {
  const es = buildProfilePageSchema({ isEn: false });
  const en = buildProfilePageSchema({ isEn: true });
  const globalId = (buildSiteGraph()['@graph'] as Array<Record<string, unknown>>).find(
    (n) => n['@type'] === 'Person',
  )!['@id'];

  it('es ProfilePage con url e idioma por locale', () => {
    expect(es['@type']).toBe('ProfilePage');
    expect(es.url).toBe(`${BASE}/sobre-mi`);
    expect(es.inLanguage).toBe('es');
    expect(en.url).toBe(`${BASE}/en/sobre-mi`);
    expect(en.inLanguage).toBe('en');
    expect(es.isPartOf).toEqual({ '@id': `${BASE}/#website` });
  });

  it('la persona conserva formación, teléfono y dirección en ambos idiomas', () => {
    for (const pagina of [es, en]) {
      expect(pagina.mainEntity.alumniOf.map((a) => a.name)).toEqual([
        'Politécnico Grancolombiano',
        'Servicio Nacional de Aprendizaje (SENA)',
        'Talento Tech Bogotá - Ministerio TIC',
      ]);
      expect(pagina.mainEntity.telephone).toBeTruthy();
      expect(pagina.mainEntity.address.addressLocality).toBe('Bogotá');
      expect(pagina.mainEntity.jobTitle).toBe('Software Engineer');
    }
  });

  it('la persona usa el mismo @id global en ambos idiomas', () => {
    expect(es.mainEntity['@type']).toBe('Person');
    expect(es.mainEntity['@id']).toBe(en.mainEntity['@id']);
    expect(es.mainEntity['@id']).toBe(globalId);
    expect(es.mainEntity.name).toBe('Omar Hernández Rey');
    expect(es.mainEntity).not.toHaveProperty('mainEntityOfPage');
  });
});

describe('SERVICE_CATALOG_ID', () => {
  it('es el mismo en todos los idiomas (sin /en/)', () => {
    expect(SERVICE_CATALOG_ID).toBe(`${BASE}/servicios#service-catalog`);
    expect(SERVICE_CATALOG_ID).not.toContain('/en/');
  });
});
