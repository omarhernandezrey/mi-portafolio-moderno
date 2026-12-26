import type { FeedPost } from '@/lib/feed';

const getFeedPostById = jest.fn();

jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: {} }));
jest.mock('@/lib/feed', () => ({
  ...jest.requireActual('@/lib/feed'),
  getFeedPostById: (...args: unknown[]) => getFeedPostById(...args),
  getFeedComments: jest.fn(),
}));
jest.mock('next/navigation', () => ({ notFound: jest.fn(), permanentRedirect: jest.fn() }));
jest.mock('@/i18n/navigation', () => ({ Link: () => null }));
jest.mock('@/components/seo/JsonLd', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/feed/FeedPostCard', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/feed/CommentSection', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/shared/Footer', () => ({ __esModule: true, default: () => null }));

import { generateMetadata } from '@/app/[locale]/comunidad/[id]/page';

const base: FeedPost = {
  id: 'p1',
  author_role: 'owner',
  author_name: 'Omar',
  lang: 'es',
  category: 'curso',
  title: 'Título',
  body: 'texto corto',
  image_urls: [],
  link_url: null,
  pinned: false,
  likes_count: 0,
  reaction_counts: {},
  comments_count: 0,
  created_at: '2026-01-01T00:00:00Z',
};

const meta = async (p: FeedPost) => {
  getFeedPostById.mockResolvedValue(p);
  return generateMetadata({ params: Promise.resolve({ locale: 'es', id: p.id }) });
};

describe('comunidad/[id] generateMetadata', () => {
  it('un post delgado emite noindex, follow', async () => {
    const m = await meta(base);
    expect(m.robots).toMatchObject({ index: false, follow: true });
  });

  it('un post de visitante emite noindex, follow', async () => {
    const m = await meta({ ...base, author_role: 'visitor', category: 'general', body: 'a'.repeat(800) });
    expect(m.robots).toMatchObject({ index: false, follow: true });
  });

  it('un post sustancial no emite robots restrictivos', async () => {
    expect((await meta({ ...base, category: 'proyecto' })).robots).toBeUndefined();
    expect((await meta({ ...base, body: 'a'.repeat(450) })).robots).toBeUndefined();
  });
});
