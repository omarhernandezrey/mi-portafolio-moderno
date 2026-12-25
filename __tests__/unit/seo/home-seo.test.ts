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

describe('src/app/[locale]/sobre-mi/page.tsx', () => {
  const fuente = readFileSync(join(process.cwd(), 'src/app/[locale]/sobre-mi/page.tsx'), 'utf8');

  it('declara la persona con buildProfilePageSchema y no con un Person propio', () => {
    expect(fuente).toMatch(/<JsonLd data=\{buildProfilePageSchema\(\{ isEn \}\)\} \/>/);
    expect(fuente).not.toMatch(/['"]@type['"]:\s*['"]Person['"]/);
  });

  it('el título, el ogSubtitle y el subtítulo visible dicen «Ingeniero de Software»', () => {
    const nuevas = [
      "title: 'Sobre Mí | Ingeniero de Software Full Stack Colombia'",
      "title: 'About Me | Full Stack Software Engineer Colombia'",
      "ogSubtitle: 'Ingeniero de Software Full Stack | Colombia'",
      "ogSubtitle: 'Full Stack Software Engineer | Colombia'",
      "'Software Engineer · Full Stack Web Developer'",
      "'Ingeniero de Software · Desarrollador Web Full Stack'",
    ];
    for (const cadena of nuevas) expect(fuente).toContain(cadena);
  });

  it('ya no quedan los títulos ni los ogSubtitle antiguos', () => {
    const antiguas = [
      "title: 'Sobre Mí | Desarrollador Full Stack Colombia'",
      "title: 'About Me | Full Stack Developer Colombia'",
      "ogSubtitle: 'Desarrollador Full Stack | Colombia'",
      "ogSubtitle: 'Full Stack Developer | Colombia'",
    ];
    for (const cadena of antiguas) expect(fuente).not.toContain(cadena);
  });

  it('los dos títulos nuevos miden 60 caracteres o menos', () => {
    const titulos = [...fuente.matchAll(/^\s*title: '([^']*(?:Sobre Mí|About Me)[^']*)'/gm)].map((m) => m[1]);
    expect(titulos).toHaveLength(2);
    for (const t of titulos) expect(t.length).toBeLessThanOrEqual(60);
  });

  it('el cargo de la tarjeta de experiencia sigue siendo «Desarrollador Web Full Stack»', () => {
    const cargo = /<h3[^>]*>\s*\{isEn \? 'Full Stack Web Developer' : 'Desarrollador Web Full Stack'\}\s*<\/h3>/;
    expect(fuente).toMatch(cargo);
  });
});

// PRODUCT.md: «Se presenta primero como "Ingeniero de Software" y después como
// "Desarrollador Web Full Stack"». El h1 es lo primero que lee un buscador.
describe('h1 del hero', () => {
  const h1 = (locale: string): string =>
    (JSON.parse(readFileSync(join(process.cwd(), `src/locales/${locale}/common.json`), 'utf8')) as { hero: { h1: string } }).hero.h1;

  it('abre con la identidad de ingeniero y sigue con la de desarrollador', () => {
    expect(h1('es')).toBe('Ingeniero de Software · Desarrollador Web Full Stack');
    expect(h1('en')).toBe('Software Engineer · Full Stack Web Developer');
  });
});

describe('homeSeo: idioma', () => {
  it('cualquier locale distinto de "en" cae en español', () => {
    expect(homeSeo('fr').locale).toBe('es');
    expect(homeSeo('es').path).toBe('');
  });
});
