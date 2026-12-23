import type { FeedPost } from '@/lib/feed';

const getFeedPosts = jest.fn();

jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: {} }));
jest.mock('@/lib/feed', () => ({
  ...jest.requireActual('@/lib/feed'),
  getFeedPosts: (...args: unknown[]) => getFeedPosts(...args),
}));

import sitemap from '@/app/sitemap';
import { getAllPosts } from '@/lib/blog';

const BASE = 'https://omarhernandezrey.com';
const CENTINELA = '2031-07-07T10:00:00.000Z';

function post(id: string, parcial: Partial<FeedPost>): FeedPost {
  return {
    id,
    author_role: 'owner',
    author_name: 'Omar',
    lang: 'es',
    category: 'curso',
    title: null,
    body: 'corto',
    image_urls: [],
    link_url: null,
    pinned: false,
    likes_count: 0,
    reaction_counts: {},
    comments_count: 0,
    created_at: '2026-03-01T00:00:00Z',
    ...parcial,
  };
}

const FEED: FeedPost[] = [
  post('proyecto-corto', { category: 'proyecto' }),
  post('skill-corto', { category: 'skill' }),
  post('curso-largo', { body: 'a'.repeat(500) }),
  post('curso-corto', {}),
  post('status-corto', { category: 'status' }),
  post('visitante-largo', { author_role: 'visitor', category: 'general', body: 'a'.repeat(900) }),
  post('proyecto-en', { category: 'proyecto', lang: 'en' }),
];

describe('sitemap', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date(CENTINELA));
    getFeedPosts.mockResolvedValue({ posts: FEED, hasMore: false });
  });
  afterEach(() => jest.useRealTimers());

  it('ninguna entrada usa la fecha del día como lastModified', async () => {
    const entradas = await sitemap();
    expect(entradas.length).toBeGreaterThan(300);
    for (const e of entradas) {
      if (e.lastModified === undefined) continue;
      expect(new Date(e.lastModified).getUTCFullYear()).not.toBe(2031);
    }
  });

  it('estáticas, hubs de servicio y servicio×ciudad no llevan lastModified', async () => {
    const entradas = await sitemap();
    const sinFecha = entradas.filter((e) => /\/(servicios|calculadora|faq|sobre-mi|recursos|privacidad)(\/|$)/.test(e.url) || e.url === BASE || e.url === `${BASE}/en`);
    expect(sinFecha.length).toBeGreaterThan(100);
    for (const e of sinFecha) expect(e.lastModified).toBeUndefined();
  });

  it('todos los alternates incluyen x-default apuntando a la URL en español', async () => {
    const entradas = await sitemap();
    const conAlt = entradas.filter((e) => e.alternates?.languages);
    expect(conAlt.length).toBeGreaterThan(300);
    for (const e of conAlt) {
      const l = e.alternates?.languages as Record<string, string>;
      expect(l['x-default']).toBe(l.es);
      expect(l.es.startsWith(`${BASE}/`) || l.es === BASE).toBe(true);
      expect(l.es.startsWith(`${BASE}/en`)).toBe(false);
    }
  });

  it('las entradas de blog usan updated ?? date del frontmatter', async () => {
    const entradas = await sitemap();
    const posts = await getAllPosts();
    const revisados = posts.filter((p) => p.updated);
    // El caso solo prueba algo si hay posts de las dos clases.
    expect(revisados.length).toBeGreaterThan(0);
    expect(revisados.length).toBeLessThan(posts.length);
    for (const p of posts) {
      const url = p.lang === 'en' ? `${BASE}/en/blog/${p.slug}` : `${BASE}/blog/${p.slug}`;
      expect(entradas.find((x) => x.url === url)?.lastModified).toEqual(new Date(p.updated ?? p.date));
    }
    for (const p of revisados) expect(p.updated).not.toBe(p.date);
  });

  it('una fecha ilegible se omite en vez de emitirse inválida', async () => {
    getFeedPosts.mockResolvedValue({
      posts: [post('fecha-rota', { category: 'proyecto', created_at: 'no-es-una-fecha' })],
      hasMore: false,
    });
    const entradas = await sitemap();
    const rota = entradas.find((e) => e.url === `${BASE}/comunidad/fecha-rota`);
    expect(rota).toBeDefined();
    expect(rota?.lastModified).toBeUndefined();
    for (const e of entradas) {
      if (e.lastModified !== undefined) expect(Number.isNaN(new Date(e.lastModified).getTime())).toBe(false);
    }
  });

  it('un post de blog con par lleva alternates es/en/x-default propios; sin par no lleva', async () => {
    const entradas = await sitemap();
    const esperado = {
      es: `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
      en: `${BASE}/en/blog/how-much-ecommerce-colombia`,
      'x-default': `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
    };
    expect(entradas.find((x) => x.url === `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`)?.alternates?.languages).toEqual(esperado);
    expect(entradas.find((x) => x.url === `${BASE}/en/blog/how-much-ecommerce-colombia`)?.alternates?.languages).toEqual(esperado);
    expect(entradas.find((x) => x.url === `${BASE}/en/blog/why-hire-colombian-developer-2026`)?.alternates).toBeUndefined();
  });

  it('la comunidad solo incluye posts indexables, con created_at', async () => {
    const entradas = await sitemap();
    const comunidad = entradas.filter((e) => e.url.includes('/comunidad/'));
    expect(comunidad.map((e) => e.url).sort()).toEqual(
      [
        `${BASE}/comunidad/proyecto-corto`,
        `${BASE}/comunidad/skill-corto`,
        `${BASE}/comunidad/curso-largo`,
        `${BASE}/en/comunidad/proyecto-en`,
      ].sort(),
    );
    for (const e of comunidad) expect(e.lastModified).toEqual(new Date('2026-03-01T00:00:00Z'));
  });
});
