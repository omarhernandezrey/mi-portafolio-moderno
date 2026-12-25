'use client';

/**
 * Lista de facturas: tarjetas a 375 px y tabla desde `lg` (la resuelve
 * `DataTable`). Recibe filas ya serializables; los importes y fechas llegan
 * formateados y la URL del PDF ya resuelta desde el servidor.
 */
import { Download, FileText } from 'lucide-react';
import {
  DataTable,
  EmptyState,
  StatusBadge,
  adminButtonClasses,
  type Column,
} from '@/components/admin/ui';

export interface FilaFactura {
  id: string;
  numero: string;
  status: string;
  cliente: string | null;
  empresa: string | null;
  /** Vencimiento ya formateado («—» si no hay). */
  vencimiento: string;
  /** Importe ya formateado con su moneda. */
  total: string;
  /** URL pública del PDF, o null si la factura no tiene. */
  pdfHref: string | null;
}

const COLUMNAS: readonly Column<FilaFactura>[] = [
  {
    id: 'numero',
    header: 'Nro. factura',
    mobile: 'primary',
    cell: (f) => (
      <span className="block min-w-0">
        <span className="admin-num block truncate font-semibold text-admin-ink">{f.numero}</span>
        <span className="admin-num block text-2xs text-text-muted">ID: {f.id.substring(0, 8)}</span>
      </span>
    ),
  },
  {
    id: 'cliente',
    header: 'Cliente',
    mobile: 'meta',
    cell: (f) => (
      <span className="block min-w-0">
        <span className="block truncate text-admin-ink">{f.cliente || 'Sin cliente'}</span>
        {f.empresa && <span className="block truncate text-2xs text-text-muted">{f.empresa}</span>}
      </span>
    ),
  },
  {
    id: 'vencimiento',
    header: 'Vencimiento',
    cell: (f) => <span className="admin-num text-xs text-text-muted">{f.vencimiento}</span>,
  },
  { id: 'estado', header: 'Estado', cell: (f) => <StatusBadge status={f.status} size="sm" /> },
  {
    id: 'total',
    header: 'Total',
    align: 'right',
    cell: (f) => <span className="admin-num font-semibold text-admin-ink">{f.total}</span>,
  },
];

export default function TablaFacturas({ filas }: { filas: readonly FilaFactura[] }) {
  return (
    <DataTable
      caption="Facturas emitidas"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(f) => f.id}
      empty={
        <EmptyState
          icon={<FileText size={20} aria-hidden="true" />}
          title="Sin facturas"
          description="No hay facturas generadas todavía."
        />
      }
      actions={(f) =>
        f.pdfHref ? (
          <a
            href={f.pdfHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Descargar factura ${f.numero}`}
            className={adminButtonClasses({ variant: 'secondary', size: 'sm' })}
          >
            <Download size={18} aria-hidden="true" className="shrink-0" />
            PDF
          </a>
        ) : (
          <span className="text-xs text-text-muted">Sin PDF</span>
        )
      }
    />
  );
}
