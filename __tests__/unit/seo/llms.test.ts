import { buildLlmsTxt, buildLlmsFullTxt, type LlmsData } from '@/lib/llms';

const BASE = 'https://omarhernandezrey.com';

const datos: LlmsData = {
  siteUrl: BASE,
  profile: {
    name: 'Nombre Prueba',
    jobTitle: 'Puesto de prueba',
    description: 'Descripción de prueba.',
    addressLocality: 'Ciudadela',
    addressCountry: 'XX',
    sameAs: ['https://github.com/alguien', 'https://www.linkedin.com/in/alguien/'],
    knowsAbout: ['React', 'SQL'],
  },
  services: [
    {
      id: 'desarrollo-web',
      name: 'Desarrollo Web',
      nameEn: 'Web Development',
      priceRange: '$1 - $2 COP',
      priceRangeUsd: '$10 - $20 USD',
      deliveryTime: '3 días',
      deliveryTimeEn: '3 days',
      benefits: ['Beneficio es'],
      benefitsEn: ['Benefit en'],
    },
    { id: 'solo-es', name: 'Solo Español', priceRange: '$3 COP', priceRangeUsd: '$30 USD', deliveryTime: '1 día', benefits: ['B'] },
  ],
  posts: [
    { title: 'Post es', slug: 'post-es', lang: 'es', description: 'Desc es', date: '2026-01-02', tags: ['a', 'b'] },
    { title: 'Post en', slug: 'post-en', lang: 'en', description: 'Desc en', date: '2026-01-03', tags: ['c'] },
  ],
  projects: [
    {
      title: { es: 'Proyecto', en: 'Project' },
      description: { es: 'Desc', en: 'Desc en' },
      technologies: ['Next.js', 'TS'],
      repository: 'https://github.com/x/y',
      demo: 'https://demo.example.com',
    },
    {
      title: { es: 'Sin enlace', en: 'No link' },
      description: { es: 'D', en: 'D en' },
      technologies: [],
      repository: '',
      demo: '',
    },
  ],
};

describe('llms.txt', () => {
  const txt = buildLlmsTxt(datos);

  it('empieza con H1, cita de resumen y secciones', () => {
    expect(txt.startsWith('# Nombre Prueba\n')).toBe(true);
    expect(txt).toMatch(/\n> .*Puesto de prueba.*Descripción de prueba\./);
    for (const s of ['## About', '## Projects', '## Services', '## Blog', '## Optional']) {
      expect(txt).toContain(s);
    }
  });

  it('todas las URLs son absolutas del dominio (o de sameAs / proyectos)', () => {
    expect(txt).toContain(`(${BASE}/sobre-mi)`);
    expect(txt).toContain(`(${BASE}/en/sobre-mi)`);
    expect(txt).toContain(`(${BASE}/servicios/desarrollo-web)`);
    expect(txt).toContain(`(${BASE}/sitemap.xml)`);
    expect(txt).toContain(`(${BASE}/feed.xml)`);
    expect(txt).toContain('(https://github.com/alguien)');
    const enlaces = [...txt.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]);
    for (const e of enlaces) expect(e).toMatch(/^https:\/\//);
  });

  it('el post en inglés vive bajo /en/blog y el español bajo /blog', () => {
    expect(txt).toContain(`[Post en](${BASE}/en/blog/post-en)`);
    expect(txt).toContain(`[Post es](${BASE}/blog/post-es)`);
  });

  it('usa nombre en inglés si existe y el español si no', () => {
    expect(txt).toContain('[Web Development]');
    expect(txt).toContain('[Solo Español]');
  });

  it('proyecto: enlaza el demo; sin enlace lista nombre y descripción', () => {
    expect(txt).toContain('[Project](https://demo.example.com): Desc en');
    expect(txt).toContain('- No link: D en');
  });

  it('el resumen no incluye cuerpo de posts ni stack', () => {
    expect(txt).not.toContain('Next.js');
    expect(txt).not.toContain('Beneficio');
  });

  it('con proyectos vacíos omite la sección sin romperse', () => {
    const sin = buildLlmsTxt({ ...datos, projects: [] });
    expect(sin).not.toContain('## Projects');
    expect(sin).toContain('## Services');
  });
});

describe('llms-full.txt', () => {
  const full = buildLlmsFullTxt(datos);

  it('añade stack, beneficios, tags y fecha', () => {
    expect(full).toContain('Next.js, TS');
    expect(full).toContain('Benefit en');
    expect(full).not.toContain('Beneficio es');
    expect(full).toContain('2026-01-02');
    expect(full).toContain('a, b');
    expect(full).toContain('3 days');
  });

  it('mantiene cabecera y secciones del resumen', () => {
    expect(full.startsWith('# Nombre Prueba\n')).toBe(true);
    expect(full).toContain('## Optional');
  });

  it('con proyectos vacíos no rompe', () => {
    expect(buildLlmsFullTxt({ ...datos, projects: [] })).not.toContain('## Projects');
  });
});
