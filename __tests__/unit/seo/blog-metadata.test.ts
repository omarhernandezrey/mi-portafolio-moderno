// La página arrastra MDX (ESM) y UI que no se necesitan para probar generateMetadata.
jest.mock('next-mdx-remote/rsc', () => ({ MDXRemote: () => null }));
jest.mock('remark-gfm', () => ({ __esModule: true, default: () => undefined }));
jest.mock('@/i18n/navigation', () => ({ Link: () => null }));
jest.mock('@/components/seo/JsonLd', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/shared/Footer', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/shared/SmoothScrollProvider', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/blog/PostCover', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/blog/ReadingProgress', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/blog/ArticleToc', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/blog/ShareButtons', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/blog/BlogNewsletterCTA', () => ({ __esModule: true, default: () => null }));

import { generateMetadata } from '@/app/[locale]/blog/[slug]/page';
import { getPostBySlug } from '@/lib/blog';

const BASE = 'https://omarhernandezrey.com';
const meta = (locale: string, slug: string) => generateMetadata({ params: Promise.resolve({ locale, slug }) });

describe('blog/[slug] generateMetadata', () => {
  it('un post con par emite hreflang es/en/x-default y deja el canonical propio', async () => {
    const m = await meta('es', 'cuanto-cuesta-ecommerce-colombia');
    expect(m.alternates?.canonical).toBe(`${BASE}/blog/cuanto-cuesta-ecommerce-colombia`);
    expect(m.alternates?.languages).toEqual({
      es: `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
      en: `${BASE}/en/blog/how-much-ecommerce-colombia`,
      'x-default': `${BASE}/blog/cuanto-cuesta-ecommerce-colombia`,
    });
    const en = await meta('en', 'how-much-ecommerce-colombia');
    expect(en.alternates?.canonical).toBe(`${BASE}/en/blog/how-much-ecommerce-colombia`);
    expect(en.alternates?.languages).toEqual(m.alternates?.languages);
  });

  it('un post sin par no emite languages', async () => {
    const m = await meta('en', 'why-hire-colombian-developer-2026');
    expect(m.alternates?.languages).toBeUndefined();
  });

  it('modifiedTime es `updated` cuando el post se revisó', async () => {
    const post = await getPostBySlug('cuanto-cuesta-ecommerce-colombia');
    expect(post?.updated).toBeDefined();
    expect(post?.updated).not.toBe(post?.date);
    const m = await meta('es', 'cuanto-cuesta-ecommerce-colombia');
    expect(m.openGraph).toMatchObject({ publishedTime: post?.date, modifiedTime: post?.updated });
  });

  it('modifiedTime es `date` cuando el post no tiene revisión', async () => {
    const post = await getPostBySlug('why-hire-colombian-developer-2026');
    expect(post?.date).toBeDefined();
    expect(post?.updated).toBeUndefined();
    const m = await meta('en', 'why-hire-colombian-developer-2026');
    expect(m.openGraph).toMatchObject({ modifiedTime: post?.date });
  });
});
