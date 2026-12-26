'use client';

/**
 * Lista de tickets: tarjetas a 375 px y tabla desde `lg` (la resuelve
 * `DataTable`). Recibe filas ya serializables; la paginación llega como `footer`.
 */
import type { ReactNode } from 'react';
import Link from 'next/link';
import { AlertCircle, ChevronRight, Ticket } from 'lucide-react';
import {
  DataTable,
  EmptyState,
  PriorityBadge,
  StatusBadge,
  adminButtonClasses,
  type Column,
} from '@/components/admin/ui';

export interface FilaTicket {
  id: string;
  title: string;
  status: string;
  priority: string;
  /** Fecha de última actividad ya formateada. */
  actualizado: string;
  cliente: string | null;
  empresa: string | null;
  /** Abierto con más de 24 h sin actividad (calculado en el servidor). */
  fueraDeSla: boolean;
}

const COLUMNAS: readonly Column<FilaTicket>[] = [
  {
    id: 'ticket',
    header: 'Ticket / Asunto',
    mobile: 'primary',
    cell: (t) => (
      <span className="flex min-w-0 items-center gap-2">
        {t.fueraDeSla && (
          <AlertCircle size={16} aria-label="Más de 24 horas sin actividad" className="shrink-0 text-admin-danger" />
        )}
        <span className="min-w-0">
          <span className="block truncate font-semibold text-admin-ink">{t.title}</span>
          <span className="admin-num block text-2xs text-text-muted">ID: {t.id.substring(0, 8)}</span>
        </span>
      </span>
    ),
  },
  {
    id: 'cliente',
    header: 'Cliente',
    mobile: 'meta',
    cell: (t) => (
      <span className="min-w-0">
        <span className="block truncate text-admin-ink">{t.cliente || 'Sin cliente'}</span>
        {t.empresa && <span className="block truncate text-2xs text-text-muted">{t.empresa}</span>}
      </span>
    ),
  },
  { id: 'prioridad', header: 'Prioridad', cell: (t) => <PriorityBadge priority={t.priority} /> },
  { id: 'estado', header: 'Estado', cell: (t) => <StatusBadge status={t.status} size="sm" /> },
  {
    id: 'actividad',
    header: 'Última actividad',
    cell: (t) => <span className="admin-num text-xs text-text-muted">{t.actualizado}</span>,
  },
];

interface TablaTicketsProps {
  filas: readonly FilaTicket[];
  footer?: ReactNode;
}

export default function TablaTickets({ filas, footer }: TablaTicketsProps) {
  return (
    <DataTable
      caption="Tickets de soporte"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(t) => t.id}
      empty={
        <EmptyState
          icon={<Ticket size={20} aria-hidden="true" />}
          title="No hay tickets activos"
          description="Crea un nuevo ticket para comenzar."
        />
      }
      actions={(t) => (
        <Link
          href={`/admin/tickets/${t.id}`}
          aria-label={`Ver ticket ${t.title}`}
          className={adminButtonClasses({ variant: 'secondary', size: 'sm' })}
        >
          Ver
          <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
        </Link>
      )}
      footer={footer}
    />
  );
}
