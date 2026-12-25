import { Filter, MessageSquare, Plus } from 'lucide-react';
import { supabaseServer } from '@/lib/supabaseServer';
import {
  AdminButton,
  AdminButtonLink,
  ErrorState,
  FilterBar,
  PageHeader,
  Pagination,
  Select,
} from '@/components/admin/ui';
import TablaPublicaciones, { type FilaPublicacion } from '@/components/admin/feed/TablaPublicaciones';
import { DEFAULT_PAGE_SIZE } from '@/lib/admin/types';
import { parsePage, pageRange } from '@/lib/admin/query';
import { getAdminRole } from '@/lib/admin/auth';
import { hasMinRole } from '@/lib/admin/roles';

export const dynamic = 'force-dynamic';

interface AdminFeedPost {
  id: string;
  author_role: 'owner' | 'visitor';
  author_name: string;
  lang: 'es' | 'en';
  category: string;
  title: string | null;
  body: string;
  status: 'published' | 'hidden';
  pinned: boolean;
  likes_count: number;
  comments_count: number;
  created_at: string;
}

async function getAdminFeedPosts(status: string, page: number, pageSize: number) {
  const { from, to } = pageRange(page, pageSize);

  let query = supabaseServer
    .from('feed_posts')
    .select(
      'id, author_role, author_name, lang, category, title, body, status, pinned, likes_count, comments_count, created_at',
      { count: 'exact' }
    )
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (status === 'published' || status === 'hidden') query = query.eq('status', status);

  const { data, error, count } = await query;
  if (error) console.error('Error fetching feed posts:', error);

  return { posts: (data ?? []) as AdminFeedPost[], total: count ?? 0, error: Boolean(error) };
}

const OPCIONES_ESTADO = [
  { value: '', label: 'Todos' },
  { value: 'published', label: 'Publicados' },
  { value: 'hidden', label: 'Ocultos' },
];

export default async function AdminFeedPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const statusFilter = params.status || '';
  const page = parsePage(params.page);
  const { posts, total, error: cargaFallida } = await getAdminFeedPosts(statusFilter, page, DEFAULT_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  const role = await getAdminRole();
  const canWrite = hasMinRole(role ?? 'viewer', 'assistant');
  const canPin = hasMinRole(role ?? 'viewer', 'owner');
  const canCreate = hasMinRole(role ?? 'viewer', 'owner');
  const canDelete = hasMinRole(role ?? 'viewer', 'owner');

  const filas: FilaPublicacion[] = posts.map((p) => ({
    id: p.id,
    authorRole: p.author_role,
    authorName: p.author_name,
    lang: p.lang,
    category: p.category,
    title: p.title,
    body: p.body,
    status: p.status,
    pinned: p.pinned,
    likes: p.likes_count,
    comments: p.comments_count,
  }));

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Comunidad"
        description="Moderación de publicaciones del feed de comunidad."
        actions={
          <>
            <AdminButtonLink
              href="/admin/feed/comments"
              icon={<MessageSquare size={18} className="shrink-0" aria-hidden="true" />}
            >
              Ver comentarios
            </AdminButtonLink>
            {canCreate && (
              <AdminButtonLink
                href="/admin/feed/new"
                variant="primary"
                icon={<Plus size={18} className="shrink-0" aria-hidden="true" />}
              >
                Nueva publicación
              </AdminButtonLink>
            )}
          </>
        }
      />

      <FilterBar label="Filtrar publicaciones" method="GET" action="/admin/feed">
        <Select
          label="Filtrar por estatus"
          hideLabel
          name="status"
          defaultValue={statusFilter}
          options={OPCIONES_ESTADO}
          containerClassName="sm:w-52"
        />
        <AdminButton type="submit" icon={<Filter size={18} className="shrink-0" aria-hidden="true" />}>
          Filtrar
        </AdminButton>
      </FilterBar>

      {cargaFallida ? (
        <ErrorState description="No se pudieron cargar las publicaciones. Intenta de nuevo en unos segundos." />
      ) : (
        <TablaPublicaciones
          filas={filas}
          canWrite={canWrite}
          canPin={canPin}
          canDelete={canDelete}
          footer={
            filas.length > 0 ? (
              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={DEFAULT_PAGE_SIZE}
                basePath="/admin/feed"
                query={{ status: statusFilter || undefined }}
              />
            ) : undefined
          }
        />
      )}
    </div>
  );
}
