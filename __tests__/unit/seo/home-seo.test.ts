import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildMetadata } from '@/lib/seo';
import { homeSeo, LAYOUT_DEFAULTS } from '@/lib/seoHome';

const VENTA = /\$|COP|USD|contrat|hire|desde|asequible|affordable|gratis|free/i;

const casos = [
  {
    locale: 'es',
    title: 'Omar Hernández Rey | Ingeniero de Software Full Stack',
    canonical: 'https://omarhernandezrey.com',
  },
  {
    locale: 'en',
    title: 'Omar Hernández Rey | Full Stack Software Engineer',
    canonical: 'https://omarhernandezrey.com/en',
  },
] as const;

describe.each(casos)('SEO de la portada ($locale)', ({ locale, title, canonical }) => {
  const seo = homeSeo(locale);

  it('título exacto y dentro del límite SERP', () => {
    expect(seo.title).toBe(title);
    expect(seo.title.length).toBeLessThanOrEqual(60);
  });

  it('descripción entre 110 y 155 caracteres', () => {
    expect(seo.description.length).toBeGreaterThanOrEqual(110);
    expect(seo.description.length).toBeLessThanOrEqual(155);
  });

  it('sin precio ni gancho de venta en título, descripción, keywords e imagen', () => {
    expect(seo.title).not.toMatch(VENTA);
    expect(seo.description).not.toMatch(VENTA);
    expect((seo.keywords ?? []).length).toBeGreaterThan(0);
    for (const k of seo.keywords ?? []) expect(k).not.toMatch(VENTA);
    expect(seo.image).toBeDefined();
    expect(seo.image).not.toMatch(VENTA);
  });

  it('buildMetadata emite title.absolute, canonical y hreflang', () => {
    const m = buildMetadata(seo);
    expect(m.title).toEqual({ absolute: title });
    expect(m.alternates?.canonical).toBe(canonical);
    expect(m.alternates?.languages).toEqual({
      es: 'https://omarhernandezrey.com',
      en: 'https://omarhernandezrey.com/en',
      'x-default': 'https://omarhernandezrey.com',
    });
  });
});

describe('valores por defecto del root layout', () => {
  it('son los mismos textos de la portada en español', () => {
    const es = homeSeo('es');
    expect(LAYOUT_DEFAULTS.title).toBe(es.title);
    expect(LAYOUT_DEFAULTS.description).toBe(es.description);
    expect(LAYOUT_DEFAULTS.keywords).toEqual(es.keywords);
    expect(LAYOUT_DEFAULTS.ogImage).toBe(es.image);
    expect(LAYOUT_DEFAULTS.ogImageAlt).not.toMatch(VENTA);
  });
});

// La portada compite por «Ingeniero de Software»; el negocio freelance se
// declara en /servicios. Estas dos páginas no pueden volver a anunciar precio
// ni un `ProfessionalService` propio: son guardas sobre el código fuente porque
// ambas son componentes de servidor que no se pueden renderizar en Jest.
describe.each(['src/app/layout.tsx', 'src/app/[locale]/page.tsx'])('%s', (ruta) => {
  const fuente = readFileSync(join(process.cwd(), ruta), 'utf8');

  it('toma su SEO de seoHome y no fija precio ni tipo de negocio', () => {
    expect(fuente).toMatch(/from ['"]@\/lib\/seoHome['"]/);
    expect(fuente).not.toMatch(/ProfessionalService|LocalBusiness|priceRange/);
    expect(fuente).not.toMatch(/@\/data\/precios/);
  });
});

describe('homeSeo: idioma', () => {
  it('cualquier locale distinto de "en" cae en español', () => {
    expect(homeSeo('fr').locale).toBe('es');
    expect(homeSeo('es').path).toBe('');
  });
});
