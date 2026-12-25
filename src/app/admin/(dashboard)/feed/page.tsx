import Link from 'next/link';
import { MessageSquare, Plus, Search, Heart, Pin, User } from 'lucide-react';
import { supabaseServer } from '@/lib/supabaseServer';
import { PageHeader, EmptyState, ErrorState, StatusBadge, Pagination } from '@/components/admin/ui';
import { AdminButtonLink } from '@/components/admin/ui/AdminButton';
import FeedPostRowActions from '@/components/admin/FeedPostRowActions';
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

  return (
    <div className="space-y-6 sm:space-y-10">
      <PageHeader
        overline="Feed Público"
        title="Comunidad"
        description="Moderación de publicaciones del feed de comunidad."
        actions={
          canCreate && (
            <AdminButtonLink href="/admin/feed/new" variant="primary" size="sm" icon={<Plus size={15} />}>
              <span className="hidden sm:inline">Nueva publicación</span>
              <span className="sm:hidden">Nueva</span>
            </AdminButtonLink>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <Link
          href="/admin/feed"
          className={`px-4 py-2 rounded-field text-2xs font-semibold uppercase tracking-[0.06em] border transition-all ${
            !statusFilter ? 'bg-primary text-background border-primary' : 'bg-admin-raised/50 border-admin-line text-text-muted hover:text-admin-ink'
          }`}
        >
          Todos
        </Link>
        <Link
          href="/admin/feed?status=published"
          className={`px-4 py-2 rounded-field text-2xs font-semibold uppercase tracking-[0.06em] border transition-all ${
            statusFilter === 'published' ? 'bg-primary text-background border-primary' : 'bg-admin-raised/50 border-admin-line text-text-muted hover:text-admin-ink'
          }`}
        >
          Publicados
        </Link>
        <Link
          href="/admin/feed?status=hidden"
          className={`px-4 py-2 rounded-field text-2xs font-semibold uppercase tracking-[0.06em] border transition-all ${
            statusFilter === 'hidden' ? 'bg-primary text-background border-primary' : 'bg-admin-raised/50 border-admin-line text-text-muted hover:text-admin-ink'
          }`}
        >
          Ocultos
        </Link>
        <AdminButtonLink href="/admin/feed/comments" size="sm" className="ml-auto" icon={<MessageSquare size={13} />}>
          Ver comentarios
        </AdminButtonLink>
      </div>

      {/* T-29/T-30: variante móvil — la tabla de abajo exige 720px de ancho
          mínimo, que a 375px solo se puede leer con scroll horizontal de
          página. */}
      <div className="space-y-3 lg:hidden">
        {cargaFallida ? (
          <ErrorState description="No se pudieron cargar las publicaciones. Intenta de nuevo en unos segundos." />
        ) : posts.length > 0 ? (
          posts.map((post) => (
            <article key={post.id} className="rounded-card border border-admin-line bg-card-bg p-4 shadow-e3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field border border-admin-line bg-admin-raised/50">
                    <User size={14} className="opacity-50" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate text-sm font-bold text-admin-ink">
                      {post.author_name}
                      {post.pinned && <Pin size={11} className="shrink-0 text-primary" />}
                    </div>
                    <div className="text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">
                      {post.author_role === 'owner' ? 'Verificado' : 'Visitante'} · {post.lang}
                    </div>
                  </div>
                </div>
                <StatusBadge status={post.status} size="sm" />
              </div>

              <div className="mt-3">
                {post.title && <div className="truncate text-sm font-bold text-admin-ink">{post.title}</div>}
                <div className="text-xs text-text-muted line-clamp-2">{post.body}</div>
              </div>

              <div className="mt-3 flex items-center justify-between border-t border-admin-line pt-3">
                <span className="rounded-full border border-primary/20 bg-primary/10 px-2.5 py-1 text-2xs font-semibold uppercase tracking-[0.06em] text-primary">
                  {post.category}
                </span>
                <div className="flex items-center gap-3 text-xs font-bold text-text-muted">
                  <span className="flex items-center gap-1"><Heart size={12} />{post.likes_count}</span>
                  <span className="flex items-center gap-1"><MessageSquare size={12} />{post.comments_count}</span>
                </div>
              </div>

              <div className="mt-3 border-t border-admin-line pt-3">
                <FeedPostRowActions
                  postId={post.id}
                  status={post.status}
                  pinned={post.pinned}
                  canWrite={canWrite}
                  canPin={canPin}
                  canDelete={canDelete}
                />
              </div>
            </article>
          ))
        ) : (
          <EmptyState icon={<Search size={24} />} title="Sin publicaciones" description="No se encontraron publicaciones con este filtro." />
        )}
      </div>

      <div className="hidden bg-card-bg rounded-card border border-admin-line shadow-e3 overflow-hidden lg:block">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-separate border-spacing-0 min-w-[720px]">
            <thead>
              <tr className="bg-admin-raised/30">
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line">Autor</th>
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line">Contenido</th>
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line">Categoría</th>
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line text-center">Likes / Comentarios</th>
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line text-center">Estatus</th>
                <th className="px-6 py-5 text-2xs uppercase tracking-[0.06em] font-semibold text-text-muted border-b border-admin-line text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-line">
              {cargaFallida ? (
                <tr>
                  <td colSpan={6} className="px-8 py-24 text-center">
                    <ErrorState description="No se pudieron cargar las publicaciones. Intenta de nuevo en unos segundos." />
                  </td>
                </tr>
              ) : posts.length > 0 ? (
                posts.map((post) => (
                  <tr key={post.id} className="hover:bg-admin-raised/60 transition-colors">
                    <td className="px-6 py-5">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-field bg-admin-raised/50 border border-admin-line flex items-center justify-center shrink-0">
                          <User size={14} className="opacity-50" />
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5 font-bold text-admin-ink text-sm">
                            {post.author_name}
                            {post.pinned && <Pin size={11} className="text-primary" />}
                          </div>
                          <div className="text-2xs text-text-muted uppercase font-semibold tracking-[0.06em]">
                            {post.author_role === 'owner' ? 'Verificado' : 'Visitante'} · {post.lang}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-5 max-w-xs">
                      {post.title && <div className="text-sm font-bold text-admin-ink truncate">{post.title}</div>}
                      <div className="text-xs text-text-muted truncate">{post.body}</div>
                    </td>
                    <td className="px-6 py-5">
                      <span className="text-2xs font-semibold uppercase tracking-[0.06em] text-primary bg-primary/10 px-2.5 py-1 rounded-full border border-primary/20">
                        {post.category}
                      </span>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <div className="flex items-center justify-center gap-3 text-xs font-bold text-text-muted">
                        <span className="flex items-center gap-1"><Heart size={12} />{post.likes_count}</span>
                        <span className="flex items-center gap-1"><MessageSquare size={12} />{post.comments_count}</span>
                      </div>
                    </td>
                    <td className="px-6 py-5 text-center">
                      <StatusBadge status={post.status} size="sm" />
                    </td>
                    <td className="px-6 py-5">
                      <FeedPostRowActions
                        postId={post.id}
                        status={post.status}
                        pinned={post.pinned}
                        canWrite={canWrite}
                        canPin={canPin}
                        canDelete={canDelete}
                      />
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-8 py-24 text-center">
                    <EmptyState icon={<Search size={40} />} title="Sin publicaciones" description="No se encontraron publicaciones con este filtro." />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-card border border-admin-line bg-card-bg">
        <Pagination
          page={page}
          totalPages={totalPages}
          total={total}
          pageSize={DEFAULT_PAGE_SIZE}
          basePath="/admin/feed"
          query={{ status: statusFilter || undefined }}
        />
      </div>
    </div>
  );
}
