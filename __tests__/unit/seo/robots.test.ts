import robots from '@/app/robots';

type Regla = { userAgent?: string | string[]; allow?: string | string[]; disallow?: string | string[] };

const reglas = (): Regla[] => robots().rules as Regla[];
const lista = (v: string | string[] | undefined): string[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

describe('robots.txt', () => {
  it('todo grupo que bloquea /api/ permite /api/og (imagen Open Graph)', () => {
    const conApi = reglas().filter((r) => lista(r.disallow).includes('/api/'));
    expect(conApi.length).toBeGreaterThan(0);
    for (const r of conApi) {
      expect(lista(r.allow)).toContain('/api/og');
    }
  });

  it('todo grupo que permite rastrear bloquea los privados y /api/ pero permite /api/og', () => {
    const privados = ['/admin/', '/api/', '/onboarding/', '/proposal/', '/auth/'];
    const rastreadores = reglas().filter((r) => !lista(r.disallow).includes('/'));
    expect(rastreadores.length).toBeGreaterThan(0);
    for (const r of rastreadores) {
      for (const p of privados) expect(lista(r.disallow)).toContain(p);
      expect(lista(r.allow)).toContain('/api/og');
    }
  });

  it('los rastreadores de IA imprescindibles siguen pudiendo leer /', () => {
    for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) {
      const r = reglas().find((x) => x.userAgent === bot);
      expect(r).toBeDefined();
      expect(lista(r?.allow)).toContain('/');
      expect(lista(r?.disallow)).not.toContain('/');
    }
  });

  it('los bots de scraping siguen bloqueados por completo', () => {
    for (const bot of ['AhrefsBot', 'SemrushBot', 'DotBot', 'MJ12bot', 'BLEXBot']) {
      const r = reglas().find((x) => x.userAgent === bot);
      expect(r).toBeDefined();
      expect(lista(r?.disallow)).toEqual(['/']);
    }
  });

  it('declara el sitemap', () => {
    const sitemap = robots().sitemap;
    expect(lista(sitemap as string | string[])).toContain('https://omarhernandezrey.com/sitemap.xml');
  });
});
