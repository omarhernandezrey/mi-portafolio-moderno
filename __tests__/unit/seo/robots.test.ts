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

  it('los privados siguen bloqueados en cada grupo que los bloquea', () => {
    const privados = ['/admin/', '/api/', '/onboarding/', '/proposal/', '/auth/'];
    const grupos = reglas().filter((r) => lista(r.disallow).includes('/api/'));
    for (const r of grupos) {
      for (const p of privados) expect(lista(r.disallow)).toContain(p);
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
