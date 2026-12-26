'use client';

/**
 * Lista de publicaciones del feed: tarjetas a 375 px y tabla desde `lg`
 * (la resuelve `DataTable`). Recibe filas ya serializables; la paginación llega
 * como `footer` y las acciones de fila son el componente cliente existente.
 */
import type { ReactNode } from 'react';
import { Heart, MessageSquare, Pin, Search } from 'lucide-react';
import { DataTable, EmptyState, StatusBadge, type Column } from '@/components/admin/ui';
import FeedPostRowActions from '@/components/admin/FeedPostRowActions';

export interface FilaPublicacion {
  id: string;
  authorRole: 'owner' | 'visitor';
  authorName: string;
  lang: string;
  category: string;
  title: string | null;
  body: string;
  status: 'published' | 'hidden';
  pinned: boolean;
  likes: number;
  comments: number;
}

export interface PermisosPublicacion {
  canWrite: boolean;
  canPin: boolean;
  canDelete: boolean;
}

const COLUMNAS: readonly Column<FilaPublicacion>[] = [
  {
    id: 'contenido',
    header: 'Contenido',
    mobile: 'primary',
    cell: (p) => (
      <span className="block min-w-0 lg:max-w-sm">
        {p.title && <span className="block truncate font-semibold text-admin-ink">{p.title}</span>}
        <span className="block text-xs font-normal text-text-muted line-clamp-2 break-words">{p.body}</span>
      </span>
    ),
  },
  {
    id: 'autor',
    header: 'Autor',
    mobile: 'meta',
    cell: (p) => (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate font-semibold text-admin-ink">{p.authorName}</span>
        {p.pinned && <Pin size={16} className="shrink-0 text-primary" role="img" aria-label="Fijada" />}
        <span className="shrink-0 text-2xs text-text-muted">
          {p.authorRole === 'owner' ? 'Verificado' : 'Visitante'} · {p.lang}
        </span>
      </span>
    ),
  },
  {
    id: 'categoria',
    header: 'Categoría',
    cell: (p) => <span className="text-xs font-semibold text-primary">{p.category}</span>,
  },
  {
    id: 'interaccion',
    header: 'Likes / Comentarios',
    cell: (p) => (
      <span className="admin-num flex items-center gap-3 text-xs text-text-muted">
        <span className="flex items-center gap-1">
          <Heart size={16} className="shrink-0" role="img" aria-label="Likes" />
          {p.likes}
        </span>
        <span className="flex items-center gap-1">
          <MessageSquare size={16} className="shrink-0" role="img" aria-label="Comentarios" />
          {p.comments}
        </span>
      </span>
    ),
  },
  { id: 'estado', header: 'Estatus', cell: (p) => <StatusBadge status={p.status} size="sm" /> },
];

interface TablaPublicacionesProps extends PermisosPublicacion {
  filas: readonly FilaPublicacion[];
  footer?: ReactNode;
}

export default function TablaPublicaciones({
  filas,
  footer,
  canWrite,
  canPin,
  canDelete,
}: TablaPublicacionesProps) {
  return (
    <DataTable
      caption="Publicaciones del feed"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(p) => p.id}
      empty={
        <EmptyState
          icon={<Search size={20} aria-hidden="true" />}
          title="Sin publicaciones"
          description="No se encontraron publicaciones con este filtro."
        />
      }
      actions={(p) => (
        <FeedPostRowActions
          postId={p.id}
          status={p.status}
          pinned={p.pinned}
          canWrite={canWrite}
          canPin={canPin}
          canDelete={canDelete}
        />
      )}
      footer={footer}
    />
  );
}
