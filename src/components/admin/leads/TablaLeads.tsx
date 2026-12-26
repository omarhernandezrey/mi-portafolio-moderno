'use client';

/**
 * Lista de leads: tarjetas a 375 px y tabla desde `lg` (la resuelve
 * `DataTable`). Las filas llegan ya serializables desde la página de servidor;
 * las columnas llevan funciones y por eso viven aquí, en el lado cliente.
 */
import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';
import { DataTable, StatusBadge, AdminButtonLink, type Column } from '@/components/admin/ui';

export interface FilaLead {
  id: string;
  name: string | null;
  email: string | null;
  company: string | null;
  type: string | null;
  service: string | null;
  budget: string | null;
  status: string | null;
  /** Fecha ya formateada en el servidor («17 nov 2026»). */
  fecha: string;
  /** Etiqueta de origen ya resuelta en el servidor («Robot de ventas»). */
  origen: string;
}

const COLUMNAS: readonly Column<FilaLead>[] = [
  {
    id: 'cliente',
    header: 'Cliente',
    mobile: 'primary',
    cell: (l) => (
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-semibold text-admin-ink">{l.name || 'Sin identificar'}</span>
        <span className="truncate text-xs font-normal text-text-muted">{l.email || 'Sin correo'}</span>
      </span>
    ),
  },
  {
    id: 'estado',
    header: 'Estado',
    mobile: 'meta',
    cell: (l) => <StatusBadge status={l.status || 'new'} size="sm" />,
  },
  {
    id: 'fecha',
    header: 'Recibido',
    mobile: 'meta',
    cell: (l) => <span className="admin-num text-xs text-text-muted">{l.fecha}</span>,
  },
  {
    id: 'origen',
    header: 'Origen',
    cell: (l) => <span className="break-words">{l.origen}</span>,
  },
  {
    id: 'empresa',
    header: 'Empresa',
    cell: (l) => (
      <span className="flex min-w-0 flex-col">
        <span className="break-words">{l.company || 'Sin dato'}</span>
        <span className="text-xs text-text-muted">{l.type || 'other'}</span>
      </span>
    ),
  },
  {
    id: 'servicio',
    header: 'Servicio',
    cell: (l) => <span className="break-words">{l.service || 'Consulta general'}</span>,
  },
  {
    id: 'presupuesto',
    header: 'Presupuesto',
    cell: (l) => <span className="admin-num break-words">{l.budget || 'Sin dato'}</span>,
  },
];

export default function TablaLeads({
  filas,
  footer,
}: {
  filas: readonly FilaLead[];
  footer?: ReactNode;
}) {
  return (
    <DataTable
      caption="Leads"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(l) => l.id}
      actions={(l) => (
        <AdminButtonLink
          href={`/admin/leads/${l.id}`}
          size="sm"
          aria-label={`Ver perfil de ${l.name || 'lead sin identificar'}`}
        >
          Ver perfil
          <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
        </AdminButtonLink>
      )}
      footer={footer}
    />
  );
}
