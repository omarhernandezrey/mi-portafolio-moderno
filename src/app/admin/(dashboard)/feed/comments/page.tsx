import { Filter } from 'lucide-react';
import { supabaseServer } from '@/lib/supabaseServer';
import {
  AdminButton,
  ErrorState,
  FilterBar,
  PageHeader,
  Pagination,
  Select,
} from '@/components/admin/ui';
import TablaComentarios, { type FilaComentario } from '@/components/admin/feed/TablaComentarios';
import { DEFAULT_PAGE_SIZE } from '@/lib/admin/types';
import { parsePage, pageRange } from '@/lib/admin/query';
import { getAdminRole } from '@/lib/admin/auth';
import { hasMinRole } from '@/lib/admin/roles';

export const dynamic = 'force-dynamic';

interface AdminFeedComment {
  id: string;
  post_id: string;
  author_name: string;
  author_email: string;
  body: string;
  status: 'published' | 'hidden';
  created_at: string;
}

async function getAdminFeedComments(status: string, page: number, pageSize: number) {
  const { from, to } = pageRange(page, pageSize);

  let query = supabaseServer
    .from('feed_comments')
    .select('id, post_id, author_name, author_email, body, status, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (status === 'published' || status === 'hidden') query = query.eq('status', status);

  const { data, error, count } = await query;
  if (error) console.error('Error fetching feed comments:', error);

  return { comments: (data ?? []) as AdminFeedComment[], total: count ?? 0, error: Boolean(error) };
}

const OPCIONES_ESTADO = [
  { value: '', label: 'Todos' },
  { value: 'published', label: 'Publicados' },
  { value: 'hidden', label: 'Ocultos' },
];

export default async function AdminFeedCommentsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const statusFilter = params.status || '';
  const page = parsePage(params.page);
  const { comments, total, error: cargaFallida } = await getAdminFeedComments(statusFilter, page, DEFAULT_PAGE_SIZE);
  const totalPages = Math.max(1, Math.ceil(total / DEFAULT_PAGE_SIZE));

  const role = await getAdminRole();
  const canWrite = hasMinRole(role ?? 'viewer', 'assistant');
  const canDelete = hasMinRole(role ?? 'viewer', 'owner');

  const filas: FilaComentario[] = comments.map((c) => ({
    id: c.id,
    postId: c.post_id,
    authorName: c.author_name,
    authorEmail: c.author_email,
    body: c.body,
    status: c.status,
  }));

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Comentarios"
        description="Moderación de comentarios del feed de comunidad."
        back={{ href: '/admin/feed', label: 'comunidad' }}
      />

      <FilterBar label="Filtrar comentarios" method="GET" action="/admin/feed/comments">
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
        <ErrorState description="No se pudieron cargar los comentarios. Intenta de nuevo en unos segundos." />
      ) : (
        <TablaComentarios
          filas={filas}
          canWrite={canWrite}
          canDelete={canDelete}
          footer={
            filas.length > 0 ? (
              <Pagination
                page={page}
                totalPages={totalPages}
                total={total}
                pageSize={DEFAULT_PAGE_SIZE}
                basePath="/admin/feed/comments"
                query={{ status: statusFilter || undefined }}
              />
            ) : undefined
          }
        />
      )}
    </div>
  );
}
