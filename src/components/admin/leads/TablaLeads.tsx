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
    // El origen va bajo la fecha y no en columna propia: medido en navegador, la columna
    // añadía 105 px y la tabla dejaba de caber a 1152 px, donde antes cabía. En la tabla
    // (`lg`) `w-0 min-w-full` hace que el origen no cuente para el ancho de la columna:
    // ocupa el que fijan la fecha y la cabecera y, si no cabe, parte línea.
    cell: (l) => (
      <span className="inline-flex flex-wrap items-baseline gap-x-2 text-xs text-text-muted lg:flex lg:flex-col">
        <span className="admin-num">{l.fecha}</span>
        <span className="lg:w-0 lg:min-w-full">
          <span className="sr-only">Origen: </span>
          {l.origen}
        </span>
      </span>
    ),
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
