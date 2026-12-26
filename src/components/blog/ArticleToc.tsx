'use client';

import { useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { ChevronDown, List } from 'lucide-react';
import type { BlogHeading } from '@/lib/blogToc';

interface ArticleTocProps {
  items: BlogHeading[];
  locale: 'es' | 'en';
}

export default function ArticleToc({ items, locale }: ArticleTocProps) {
  const [activeId, setActiveId] = useState(items[0]?.id ?? '');
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const label = locale === 'en' ? 'Contents' : 'Contenido';
  const countLabel = String(items.length).padStart(2, '0');

  useEffect(() => {
    if (items.length === 0) return;

    const elements = items
      .map((item) => document.getElementById(item.id))
      .filter((element): element is HTMLElement => Boolean(element));

    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);

        if (visible[0]) setActiveId(visible[0].target.id);
      },
      { rootMargin: '-15% 0px -70% 0px', threshold: 0 },
    );

    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, [items]);

  if (items.length === 0) return null;

  const renderList = (mobile = false) => (
    <ol className="mt-3 space-y-0.5">
      {items.map((item, index) => {
        const active = activeId === item.id;

        return (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={active ? 'location' : undefined}
              onClick={() => {
                setActiveId(item.id);
                if (mobile) detailsRef.current?.removeAttribute('open');
              }}
              className={clsx(
                'group flex min-h-11 items-center gap-3 border-l py-2 pl-3 pr-2 text-sm leading-snug transition-colors duration-base ease-out-expo',
                item.level === 3 && 'pl-6',
                active
                  ? 'border-primary text-[color:var(--site-accent-ink)]'
                  : 'border-[color:var(--site-line)] text-[color:var(--site-ink-soft)] hover:border-[color:var(--site-line-strong)] hover:text-text-main',
              )}
            >
              <span className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span>{item.text}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );

  return (
    <>
      <nav aria-label={label} className="hidden lg:sticky lg:top-28 lg:block">
        <div className="flex items-center justify-between border-b border-[color:var(--site-line)] pb-3">
          <p className="site-kicker">{label}</p>
          <span className="font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">{countLabel}</span>
        </div>
        <div className="max-h-[calc(100vh-12rem)] overflow-y-auto scrollbar-hide">{renderList()}</div>
      </nav>

      <details
        ref={detailsRef}
        className="site-card site-card--flat group lg:hidden"
      >
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 min-h-11 px-5 py-3 [&::-webkit-details-marker]:hidden">
          <span className="site-kicker inline-flex items-center gap-2">
            <List size={14} aria-hidden="true" />
            {label}
          </span>
          <span className="inline-flex items-center gap-2 font-mono-label text-xs tracking-[0.14em] text-[color:var(--site-ink-faint)]">
            {countLabel}
            <ChevronDown size={14} aria-hidden="true" className="transition-transform group-open:rotate-180" />
          </span>
        </summary>
        <div className="border-t border-[color:var(--site-line)] px-3 pb-3">{renderList(true)}</div>
      </details>
    </>
  );
}
