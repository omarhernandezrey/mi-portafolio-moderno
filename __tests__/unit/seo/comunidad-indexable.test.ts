import { esPostIndexable, MIN_CARACTERES_INDEXABLE, type FeedPost } from '@/lib/feed';

jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: {} }));

function post(parcial: Partial<FeedPost>): FeedPost {
  return {
    id: 'p1',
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
    created_at: '2026-01-01T00:00:00Z',
    ...parcial,
  };
}

describe('esPostIndexable', () => {
  it('el umbral es 400 caracteres', () => {
    expect(MIN_CARACTERES_INDEXABLE).toBe(400);
  });

  it('owner de proyecto o skill es indexable aunque sea corto', () => {
    expect(esPostIndexable(post({ category: 'proyecto' }))).toBe(true);
    expect(esPostIndexable(post({ category: 'skill' }))).toBe(true);
  });

  it('owner de otra categoría solo es indexable con cuerpo largo', () => {
    expect(esPostIndexable(post({ category: 'curso', body: 'a'.repeat(399) }))).toBe(false);
    expect(esPostIndexable(post({ category: 'curso', body: 'a'.repeat(400) }))).toBe(true);
    expect(esPostIndexable(post({ category: 'status', body: 'a'.repeat(450) }))).toBe(true);
    expect(esPostIndexable(post({ category: 'status' }))).toBe(false);
  });

  it('el relleno con espacios no cuenta: se mide el cuerpo ya recortado', () => {
    const relleno = ' '.repeat(300) + 'a'.repeat(100);
    expect(esPostIndexable(post({ category: 'curso', body: relleno }))).toBe(false);
  });

  it('un visitante nunca es indexable', () => {
    expect(esPostIndexable(post({ author_role: 'visitor', category: 'general', body: 'a'.repeat(900) }))).toBe(false);
    expect(esPostIndexable(post({ author_role: 'visitor', category: 'proyecto' }))).toBe(false);
  });
});
