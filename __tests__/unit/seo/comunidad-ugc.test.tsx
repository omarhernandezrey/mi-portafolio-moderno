import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { FeedPost } from '@/lib/feed';

jest.mock('@/i18n/navigation', () => ({ Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a> }));
jest.mock('@/hooks/useTranslation', () => ({ useTranslation: () => ({ t: (k: string) => k, language: 'es' }) }));
jest.mock('@/components/feed/FeedBadge', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/feed/FeedImageGrid', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/feed/ReactionButton', () => ({ __esModule: true, default: () => null, REACTIONS: [] }));
jest.mock('@/components/feed/ShareButton', () => ({ __esModule: true, default: () => null }));

import FeedPostCard from '@/components/feed/FeedPostCard';

const base: FeedPost = {
  id: 'p1',
  author_role: 'owner',
  author_name: 'Omar',
  lang: 'es',
  category: 'general',
  title: null,
  body: 'texto',
  image_urls: [],
  link_url: 'https://ejemplo.com/x',
  pinned: false,
  likes_count: 0,
  reaction_counts: {},
  comments_count: 0,
  created_at: '2026-01-01T00:00:00Z',
};

const rel = (p: FeedPost) => /rel="([^"]*)"/.exec(renderToStaticMarkup(<FeedPostCard post={p} />))?.[1];

describe('enlace externo de un post de comunidad', () => {
  it('el de un visitante lleva ugc nofollow', () => {
    expect(rel({ ...base, author_role: 'visitor' })).toBe('ugc nofollow noopener noreferrer');
  });
  it('el de un post del owner no cambia', () => {
    expect(rel(base)).toBe('noopener noreferrer');
  });
});
