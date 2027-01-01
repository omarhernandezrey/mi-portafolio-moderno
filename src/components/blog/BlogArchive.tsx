'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import {
  ArrowDown,
  ArrowUpRight,
  CalendarDays,
  ChevronDown,
  Clock3,
  Command,
  Search,
  X,
} from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CIFRAS, respuestaMenosDe } from '@/data/cifras';
import type { PostMetadata } from '@/lib/blog';
import { BLOG_TOPICS, getPostTopics, getPrimaryTopic } from '@/data/blogTopics';
import ScrollReveal from '@/components/shared/ScrollReveal';
import PostCover from './PostCover';

type SortOption = 'newest' | 'oldest' | 'longest';

/** Cuántas entradas muestra el archivo antes de pulsar «cargar más». */
const VENTANA_INICIAL = 6;

interface BlogArchiveProps {
  posts: PostMetadata[];
  locale: 'es' | 'en';
}

function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function formatDate(date: string, locale: 'es' | 'en', options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString(locale === 'en' ? 'en-US' : 'es-CO', options);
}

function sortPosts(posts: PostMetadata[], sort: SortOption): PostMetadata[] {
  return [...posts].sort((a, b) => {
    if (sort === 'oldest') return a.date.localeCompare(b.date);
    if (sort === 'longest') {
      return (b.readingTime ?? 0) - (a.readingTime ?? 0) || b.date.localeCompare(a.date);
    }
    return b.date.localeCompare(a.date);
  });
}

/** Metadato en mono: 0.75rem, tinta tenue (≥4.5:1 en las diez paletas). */
const META = 'font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]';

function TopicChip({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={clsx(
        'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-chip border px-4 font-mono-label text-xs tracking-[0.12em] transition-colors duration-base ease-out-expo',
        active
          ? 'border-primary bg-primary text-[color:var(--site-on-primary)]'
          : 'border-[color:var(--site-line-strong)] bg-card-bg text-[color:var(--site-ink-soft)] hover:border-primary hover:text-text-main',
      )}
    >
      {label}
      <span className={active ? 'opacity-80' : 'text-[color:var(--site-ink-faint)]'}>{count}</span>
    </button>
  );
}

function FeaturedEssay({
  post,
  locale,
  index,
}: {
  post: PostMetadata;
  locale: 'es' | 'en';
  index: number;
}) {
  const topic = getPrimaryTopic(post, locale);

  return (
    <ScrollReveal y={20}>
      <Link
        href={`/blog/${post.slug}`}
        className="site-card site-card--interactive group relative block overflow-hidden"
      >
        <div className="grid lg:grid-cols-12">
          <div className="order-2 flex flex-col justify-between p-6 sm:p-10 lg:order-1 lg:col-span-7 lg:p-12">
            <div>
              <div className={clsx('flex flex-wrap items-center gap-3', META)}>
                <span className="site-kicker">
                  {locale === 'en' ? 'Cover story' : 'Ensayo de portada'}
                </span>
                <span className="h-px w-6 bg-[color:var(--site-line-strong)]" aria-hidden="true" />
                <span>{topic?.label ?? (locale === 'en' ? 'Essay' : 'Ensayo')}</span>
              </div>

              <h2 className="mt-6 font-display text-3xl font-medium italic leading-[1.04] text-text-main sm:text-4xl xl:text-5xl">
                {post.title}
              </h2>

              <p className="mt-5 line-clamp-3 text-base leading-relaxed text-[color:var(--site-ink-soft)]">
                {post.description}
              </p>
            </div>

            <div className="mt-9">
              <div className={clsx('flex flex-wrap items-center gap-x-5 gap-y-2', META)}>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays size={12} aria-hidden="true" />
                  <time dateTime={post.date}>
                    {formatDate(post.date, locale, { day: '2-digit', month: 'long', year: 'numeric' })}
                  </time>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock3 size={12} aria-hidden="true" />
                  {post.readingTime ?? 5} min
                </span>
                <span>{post.author}</span>
              </div>

              <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[color:var(--site-line)] pt-5">
                <div className="flex flex-wrap gap-1.5">
                  {post.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="site-chip">
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className="inline-flex items-center gap-2 font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-accent-ink)]">
                  {locale === 'en' ? 'Read the essay' : 'Leer el ensayo'}
                  <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              </div>
            </div>
          </div>

          <div className="order-1 min-h-[260px] overflow-hidden border-b border-[color:var(--site-line)] sm:min-h-[320px] lg:order-2 lg:col-span-5 lg:min-h-full lg:border-b-0 lg:border-l">
            <PostCover
              post={post}
              locale={locale}
              index={index}
              variant="featured"
              className="h-full min-h-[260px] sm:min-h-[320px]"
            />
          </div>
        </div>
      </Link>
    </ScrollReveal>
  );
}

function EssayCard({
  post,
  locale,
  index,
}: {
  post: PostMetadata;
  locale: 'es' | 'en';
  index: number;
}) {
  const topic = getPrimaryTopic(post, locale);

  return (
    <Link
      href={`/blog/${post.slug}`}
      className="site-card site-card--interactive group flex h-full flex-col overflow-hidden"
    >
      <div className="relative aspect-[16/10] overflow-hidden border-b border-[color:var(--site-line)]">
        <PostCover post={post} locale={locale} index={index} className="h-full w-full" />
      </div>

      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <div className={clsx('flex items-center justify-between gap-3', META)}>
          <span className="text-[color:var(--site-accent-ink)]">
            {topic?.label ?? (locale === 'en' ? 'Essay' : 'Ensayo')}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays size={12} aria-hidden="true" />
            <time dateTime={post.date}>
              {formatDate(post.date, locale, { day: '2-digit', month: 'short' })}
            </time>
          </span>
        </div>

        <h3 className="mt-3 font-display text-xl font-medium italic leading-snug text-text-main sm:text-2xl">
          {post.title}
        </h3>

        <p className="mb-5 mt-2.5 line-clamp-2 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
          {post.description}
        </p>

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-[color:var(--site-line)] pt-4">
          <span className={clsx('inline-flex items-center gap-1.5', META)}>
            <Clock3 size={12} aria-hidden="true" />
            {post.readingTime ?? 5} min
          </span>
          <span className="inline-flex items-center gap-1.5 font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-accent-ink)]">
            {locale === 'en' ? 'Read' : 'Leer'}
            <ArrowUpRight size={12} aria-hidden="true" />
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function BlogArchive({ posts, locale }: BlogArchiveProps) {
  const [query, setQuery] = useState('');
  const [activeTopic, setActiveTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<SortOption>('newest');
  // La ventana de «cargar más» viaja JUNTO a la firma de los filtros a los
  // que pertenece. Antes su reinicio lo hacía un efecto que observaba
  // `[query, activeTopic, sort]`: eso pintaba una vez la ventana ampliada
  // sobre el conjunto nuevo y solo después la recortaba. Derivándola, el
  // tamaño correcto sale en el mismo render.
  //
  // Y es robusto por construcción: si mañana se añade otro filtro, basta
  // meterlo en la firma y el reinicio pasa a cubrirlo. Con el efecto había
  // que acordarse de añadirlo también a su lista de dependencias.
  const [ventana, setVentana] = useState({ cantidad: VENTANA_INICIAL, firma: '' });
  const searchRef = useRef<HTMLInputElement>(null);

  const topics = BLOG_TOPICS[locale];

  const indexBySlug = useMemo(() => {
    return new Map(posts.map((post, index) => [post.slug, index + 1]));
  }, [posts]);

  const topicCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const topic of topics) {
      counts[topic.id] = posts.filter((post) =>
        getPostTopics(post, locale).some((postTopic) => postTopic.id === topic.id),
      ).length;
    }
    return counts;
  }, [posts, locale, topics]);

  const filteredPosts = useMemo(() => {
    const normalizedQuery = normalize(query.trim());
    const topic = activeTopic ? topics.find((item) => item.id === activeTopic) : null;

    const matches = posts.filter((post) => {
      if (topic && !getPostTopics(post, locale).some((postTopic) => postTopic.id === topic.id)) {
        return false;
      }
      if (!normalizedQuery) return true;

      const haystack = normalize(
        [
          post.title,
          post.description,
          post.author,
          ...post.tags,
          ...getPostTopics(post, locale).map((postTopic) => postTopic.label),
        ].join(' '),
      );

      return haystack.includes(normalizedQuery);
    });

    return sortPosts(matches, sort);
  }, [posts, query, activeTopic, sort, locale, topics]);

  const firmaDeFiltros = `${query}\u0000${activeTopic ?? ''}\u0000${sort}`;
  const visible = ventana.firma === firmaDeFiltros ? ventana.cantidad : VENTANA_INICIAL;

  const isDefaultView = query.trim() === '' && activeTopic === null && sort === 'newest';
  const featuredPost = isDefaultView ? filteredPosts[0] : undefined;
  const archivePosts = isDefaultView ? filteredPosts.slice(1) : filteredPosts;
  const visiblePosts = archivePosts.slice(0, visible);
  const hasMore = archivePosts.length > visible;

  const startHere = useMemo(() => {
    const picks: PostMetadata[] = [];
    const picked = new Set<string>();
    const priority = locale === 'en' ? ['pricing', 'development', 'seo'] : ['precios', 'desarrollo', 'seo'];

    for (const topicId of priority) {
      const post = posts.find(
        (candidate) =>
          !picked.has(candidate.slug) &&
          getPostTopics(candidate, locale).some((topic) => topic.id === topicId),
      );
      if (post) {
        picks.push(post);
        picked.add(post.slug);
      }
    }

    for (const post of posts) {
      if (picks.length >= 3) break;
      if (!picked.has(post.slug)) {
        picks.push(post);
        picked.add(post.slug);
      }
    }

    return picks.slice(0, 3);
  }, [posts, locale]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      const isSearchShortcut =
        (event.key === '/' && !isTyping) ||
        ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k');

      if (!isSearchShortcut) return;
      event.preventDefault();
      searchRef.current?.focus();
      searchRef.current?.select();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleTopicChange = (topicId: string | null) => {
    setActiveTopic(topicId);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      window.setTimeout(() => {
        document.getElementById('archive')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    }
  };

  const clearFilters = () => {
    setQuery('');
    setActiveTopic(null);
    setSort('newest');
  };

  const resultsLabel =
    locale === 'en'
      ? `${filteredPosts.length} ${filteredPosts.length === 1 ? 'essay' : 'essays'}`
      : `${filteredPosts.length} ${filteredPosts.length === 1 ? 'ensayo' : 'ensayos'}`;

  return (
    <section id="archive" className="min-w-0 scroll-mt-24 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="site-kicker">{locale === 'en' ? 'The Archive' : 'El Archivo'}</p>
          <h2 className="mt-2 font-display text-3xl font-medium italic tracking-tight text-text-main sm:text-4xl">
            {locale === 'en' ? 'Every essay, indexed' : 'Todos los ensayos, indexados'}
          </h2>
        </div>
        <p className={META}>
          {locale === 'en'
            ? 'Filter by topic, search, or sort the archive'
            : 'Filtra por tema, busca o reordena el archivo'}
        </p>
      </div>

      <div className="space-y-5 border-y border-[color:var(--site-line)] py-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-md">
            <Search
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[color:var(--site-ink-faint)]"
            />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={
                locale === 'en' ? 'Search title or topic…' : 'Buscar título o tema…'
              }
              aria-label={locale === 'en' ? 'Search the archive' : 'Buscar en el archivo'}
              className="site-field w-full !pl-11 !pr-14 text-base"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label={locale === 'en' ? 'Clear search' : 'Limpiar búsqueda'}
                className="absolute right-1 top-1/2 inline-flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-field text-[color:var(--site-ink-soft)] transition-colors hover:text-text-main"
              >
                <X size={16} aria-hidden="true" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-1 rounded-chip border border-[color:var(--site-line-strong)] px-2 py-1 font-mono-label text-xs tracking-normal text-[color:var(--site-ink-faint)] sm:flex">
                <Command size={10} aria-hidden="true" /> K
              </kbd>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 lg:justify-end">
            <span aria-live="polite" className={META}>
              {resultsLabel}
            </span>
            <div className="relative">
              <label htmlFor="blog-sort" className="sr-only">
                {locale === 'en' ? 'Sort essays' : 'Ordenar ensayos'}
              </label>
              <select
                id="blog-sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOption)}
                className="site-field appearance-none !pr-10 text-base"
              >
                <option value="newest">{locale === 'en' ? 'Newest first' : 'Más recientes'}</option>
                <option value="oldest">{locale === 'en' ? 'Oldest first' : 'Más antiguos'}</option>
                <option value="longest">{locale === 'en' ? 'Longest read' : 'Lectura más larga'}</option>
              </select>
              <ChevronDown
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[color:var(--site-ink-faint)]"
              />
            </div>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2 overflow-x-auto pb-1 scrollbar-hide">
          <TopicChip
            active={activeTopic === null}
            count={posts.length}
            label={locale === 'en' ? 'All topics' : 'Todos los temas'}
            onClick={() => handleTopicChange(null)}
          />
          {topics.map((topic) => (
            <TopicChip
              key={topic.id}
              active={activeTopic === topic.id}
              count={topicCounts[topic.id] ?? 0}
              label={topic.label}
              onClick={() => handleTopicChange(topic.id)}
            />
          ))}
        </div>
      </div>

      {featuredPost && (
        <FeaturedEssay
          post={featuredPost}
          locale={locale}
          index={indexBySlug.get(featuredPost.slug) ?? 1}
        />
      )}

      <div className="grid gap-8 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          {visiblePosts.length > 0 ? (
            <div className="grid gap-5 sm:grid-cols-2">
              {visiblePosts.map((post, index) => (
                <ScrollReveal key={post.slug} delay={(index % 2) * 0.06} className="h-full">
                  <EssayCard
                    post={post}
                    locale={locale}
                    index={indexBySlug.get(post.slug) ?? index + 1}
                  />
                </ScrollReveal>
              ))}
            </div>
          ) : (
            <div className="rounded-card border border-dashed border-[color:var(--site-line-strong)] px-6 py-16 text-center">
              <Search size={32} strokeWidth={1} aria-hidden="true" className="mx-auto text-[color:var(--site-ink-faint)]" />
              <p className="mt-5 font-display text-2xl font-medium italic text-text-main">
                {locale === 'en' ? 'No essays found' : 'Sin resultados'}
              </p>
              <p className="mx-auto mt-2 max-w-sm text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                {locale === 'en'
                  ? `Nothing matched “${query}”. Try another term or clear the filters.`
                  : `No encontramos coincidencias para “${query}”. Prueba con otro término o limpia los filtros.`}
              </p>
              <button
                type="button"
                onClick={clearFilters}
                className="site-btn site-btn--primary mt-6"
              >
                {locale === 'en' ? 'Clear filters' : 'Limpiar filtros'}
                <X size={14} aria-hidden="true" />
              </button>
            </div>
          )}

          {hasMore && (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={() =>
                  setVentana({ cantidad: visible + VENTANA_INICIAL, firma: firmaDeFiltros })
                }
                className="site-btn site-btn--ghost"
              >
                {locale === 'en' ? 'Load more essays' : 'Cargar más ensayos'}
                <ArrowDown size={14} aria-hidden="true" />
              </button>
            </div>
          )}
        </div>

        <aside className="min-w-0 lg:col-span-4">
          <div className="space-y-5 lg:sticky lg:top-28">
            <div className="site-card site-card--flat p-6">
              <div className="flex items-center justify-between">
                <p className="site-kicker">{locale === 'en' ? 'Topic index' : 'Índice de temas'}</p>
                <span className={META}>{topics.length.toString().padStart(2, '0')}</span>
              </div>
              <div className="mt-4 space-y-1">
                {[{ id: null, label: locale === 'en' ? 'All essays' : 'Todos los ensayos', count: posts.length }, ...topics.map((topic) => ({ id: topic.id as string | null, label: topic.label, count: topicCounts[topic.id] ?? 0 }))].map((item) => (
                  <button
                    key={item.id ?? 'all'}
                    type="button"
                    onClick={() => handleTopicChange(item.id)}
                    aria-pressed={activeTopic === item.id}
                    className={clsx(
                      'flex min-h-11 w-full items-center justify-between gap-3 rounded-field border px-3 text-left text-[0.9375rem] transition-colors duration-base ease-out-expo',
                      activeTopic === item.id
                        ? 'border-[color:var(--site-line-strong)] text-[color:var(--site-accent-ink)]'
                        : 'border-transparent text-[color:var(--site-ink-soft)] hover:text-text-main',
                    )}
                  >
                    <span>{item.label}</span>
                    <span className={META}>{item.count}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="site-card site-card--flat p-6">
              <p className="site-kicker">{locale === 'en' ? 'About the author' : 'Sobre el autor'}</p>
              <div className="mt-5 flex items-center gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-card border border-[color:var(--site-line-strong)] font-display text-xl font-medium italic text-[color:var(--site-accent-ink)]">
                  OH
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg font-medium italic text-text-main">Omar Hernández Rey</p>
                  <p className="mt-0.5 text-sm text-[color:var(--site-ink-faint)]">Full Stack Developer · Bogotá</p>
                </div>
              </div>
              <p className="mt-5 text-[0.9375rem] leading-relaxed text-[color:var(--site-ink-soft)]">
                {locale === 'en'
                  ? 'Field notes from building web products for companies and founders in Colombia and abroad. Code, pricing, SEO, and the decisions behind them.'
                  : 'Notas de campo construyendo productos web para empresas y fundadores en Colombia y el exterior. Código, precios, SEO y las decisiones detrás.'}
              </p>
              <dl className="site-spec mt-5">
                <div>
                  <dt>{locale === 'en' ? 'Years' : 'Años'}</dt>
                  <dd>{CIFRAS.aniosExperiencia}+</dd>
                </div>
                <div>
                  <dt>{locale === 'en' ? 'Featured' : 'Destacados'}</dt>
                  <dd>{CIFRAS.proyectosDestacados}+</dd>
                </div>
                <div>
                  <dt>{locale === 'en' ? 'Response' : 'Respuesta'}</dt>
                  <dd>{respuestaMenosDe(locale === 'en' ? 'en' : 'es')}</dd>
                </div>
              </dl>
              <Link
                href="/sobre-mi"
                className="site-link mt-3 inline-flex min-h-11 items-center gap-1.5 font-mono-label text-xs tracking-[0.14em]"
              >
                {locale === 'en' ? 'Meet the author' : 'Conocer al autor'}
                <ArrowUpRight size={12} aria-hidden="true" />
              </Link>
            </div>

            {startHere.length > 0 && (
              <div className="site-card site-card--flat p-6">
                <p className="site-kicker">{locale === 'en' ? 'Start here' : 'Por dónde empezar'}</p>
                <div className="mt-3 divide-y divide-[color:var(--site-line)]">
                  {startHere.map((post, index) => (
                    <Link
                      key={post.slug}
                      href={`/blog/${post.slug}`}
                      className="group flex min-h-11 items-start gap-3 py-3.5 first:pt-2 last:pb-2"
                    >
                      <span className={clsx('mt-0.5', META)}>
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="flex-1 text-[0.9375rem] font-semibold leading-snug text-[color:var(--site-ink-soft)] transition-colors group-hover:text-text-main">
                        {post.title}
                      </span>
                      <ArrowUpRight
                        size={12}
                        aria-hidden="true"
                        className="mt-1 shrink-0 text-[color:var(--site-ink-faint)] transition-colors group-hover:text-[color:var(--site-accent-ink)]"
                      />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <p className={clsx('px-2 leading-relaxed', META)}>
              {locale === 'en'
                ? 'Written in MDX · Built with Next.js · No tracking pixels'
                : 'Escrito en MDX · Construido con Next.js · Sin píxeles de seguimiento'}
            </p>
          </div>
        </aside>
      </div>
    </section>
  );
}
