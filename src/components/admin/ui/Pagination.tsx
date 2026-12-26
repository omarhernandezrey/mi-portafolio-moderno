import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface PaginationProps {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  /** Base path sin query, ej. /admin/leads */
  basePath: string;
  /** Query params a preservar (sin page) */
  query?: Record<string, string | undefined>;
}

function buildHref(
  basePath: string,
  page: number,
  query: Record<string, string | undefined>
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value) params.set(key, value);
  }
  if (page > 1) params.set('page', String(page));
  const queryString = params.toString();
  return queryString ? `${basePath}?${queryString}` : basePath;
}

export default function Pagination({
  page,
  totalPages,
  total,
  pageSize,
  basePath,
  query = {},
}: PaginationProps) {
  if (total === 0) return null;

  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  const hasPrev = page > 1;
  const hasNext = page < totalPages;

  const buttonBase =
    'inline-flex min-h-11 items-center gap-1.5 rounded-field border px-3 py-2 text-xs font-semibold transition-colors';
  const enabled =
    'border-admin-line bg-admin-raised text-admin-ink hover:border-text-muted/50 hover:bg-admin-line/70';
  const disabled =
    'cursor-not-allowed border-admin-line/60 bg-transparent text-text-muted/50';

  return (
    <div className="flex flex-col items-center justify-between gap-3 border-t border-admin-line px-4 py-3 sm:flex-row">
      <span className="text-xs tabular-nums text-text-muted">
        Mostrando {from}–{to} de {total}
      </span>
      <div className="flex items-center gap-2">
        {hasPrev ? (
          <Link
            href={buildHref(basePath, page - 1, query)}
            className={`${buttonBase} ${enabled}`}
            prefetch={false}
          >
            <ChevronLeft size={16} className="shrink-0" />
            Anterior
          </Link>
        ) : (
          <span className={`${buttonBase} ${disabled}`}>
            <ChevronLeft size={16} className="shrink-0" />
            Anterior
          </span>
        )}
        <span className="px-2 font-mono text-xs tabular-nums text-text-muted">
          {page} / {totalPages || 1}
        </span>
        {hasNext ? (
          <Link
            href={buildHref(basePath, page + 1, query)}
            className={`${buttonBase} ${enabled}`}
            prefetch={false}
          >
            Siguiente
            <ChevronRight size={16} className="shrink-0" />
          </Link>
        ) : (
          <span className={`${buttonBase} ${disabled}`}>
            Siguiente
            <ChevronRight size={16} className="shrink-0" />
          </span>
        )}
      </div>
    </div>
  );
}
