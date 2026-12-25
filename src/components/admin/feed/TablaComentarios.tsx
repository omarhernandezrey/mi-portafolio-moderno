'use client';

/**
 * Lista de comentarios del feed: tarjetas a 375 px y tabla desde `lg`
 * (la resuelve `DataTable`). Recibe filas ya serializables; la paginación llega
 * como `footer` y las acciones de fila son el componente cliente existente.
 */
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ExternalLink, Mail, MessageSquare } from 'lucide-react';
import { DataTable, EmptyState, StatusBadge, type Column } from '@/components/admin/ui';
import FeedCommentRowActions from '@/components/admin/FeedCommentRowActions';

export interface FilaComentario {
  id: string;
  postId: string;
  authorName: string;
  authorEmail: string;
  body: string;
  status: 'published' | 'hidden';
}

const COLUMNAS: readonly Column<FilaComentario>[] = [
  {
    id: 'comentario',
    header: 'Comentario',
    mobile: 'primary',
    cell: (c) => (
      <span className="block min-w-0 text-xs font-normal text-text-muted line-clamp-2 break-words lg:max-w-sm">
        {c.body}
      </span>
    ),
  },
  {
    id: 'autor',
    header: 'Autor',
    mobile: 'meta',
    cell: (c) => (
      <span className="block min-w-0">
        <span className="block truncate font-semibold text-admin-ink">{c.authorName}</span>
        <span className="flex items-center gap-1 text-2xs text-text-muted">
          <Mail size={16} className="shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-all">{c.authorEmail}</span>
        </span>
      </span>
    ),
  },
  {
    id: 'publicacion',
    header: 'Publicación',
    cell: (c) => (
      <Link
        href={`/comunidad/${c.postId}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex min-h-11 items-center gap-1 text-xs font-semibold text-primary hover:underline"
      >
        Ver post
        <ExternalLink size={16} className="shrink-0" aria-hidden="true" />
      </Link>
    ),
  },
  { id: 'estado', header: 'Estatus', cell: (c) => <StatusBadge status={c.status} size="sm" /> },
];

interface TablaComentariosProps {
  filas: readonly FilaComentario[];
  canWrite: boolean;
  canDelete: boolean;
  footer?: ReactNode;
}

export default function TablaComentarios({ filas, canWrite, canDelete, footer }: TablaComentariosProps) {
  return (
    <DataTable
      caption="Comentarios del feed"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(c) => c.id}
      empty={
        <EmptyState
          icon={<MessageSquare size={20} aria-hidden="true" />}
          title="Sin comentarios"
          description="No se encontraron comentarios con este filtro."
        />
      }
      actions={(c) => (
        <FeedCommentRowActions
          commentId={c.id}
          status={c.status}
          canWrite={canWrite}
          canDelete={canDelete}
        />
      )}
      footer={footer}
    />
  );
}
