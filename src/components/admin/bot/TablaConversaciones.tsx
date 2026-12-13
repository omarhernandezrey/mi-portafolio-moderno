'use client';

/**
 * Lista de conversaciones del bot: tarjetas a 375 px y tabla desde `lg`
 * (la resuelve `DataTable`). Cada fila abre el detalle.
 */
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { DataTable, adminButtonClasses, type Column } from '@/components/admin/ui';
import type { FilaConversacion } from '@/lib/bot/admin';
import { EtiquetaEstado, EtiquetaNoLeida, EtiquetaTemperatura, fechaHora } from './etiquetas';

const COLUMNAS: readonly Column<FilaConversacion>[] = [
  {
    id: 'cliente',
    header: 'Cliente',
    mobile: 'primary',
    cell: (f) => (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-bold text-admin-ink">{f.visitorName ?? 'Sin nombre'}</span>
        {f.noLeida && <EtiquetaNoLeida />}
      </span>
    ),
  },
  { id: 'hora', header: 'Último mensaje', mobile: 'meta', cell: (f) => fechaHora(f.ultimoMensajeAt ?? f.createdAt) },
  { id: 'estado', header: 'Estado', cell: (f) => <EtiquetaEstado estado={f.botStatus} /> },
  { id: 'temperatura', header: 'Temperatura', cell: (f) => <EtiquetaTemperatura temperatura={f.temperature} /> },
  { id: 'negocio', header: 'Negocio', cell: (f) => f.businessType ?? 'Sin dato' },
  {
    id: 'mensaje',
    header: 'Mensaje',
    width: 'w-[34%]',
    cell: (f) => <span className="line-clamp-2 text-text-muted">{f.ultimoMensaje ?? 'Sin mensajes'}</span>,
  },
];

export default function TablaConversaciones({ filas }: { filas: readonly FilaConversacion[] }) {
  return (
    <DataTable
      caption="Conversaciones del bot de ventas"
      columns={COLUMNAS}
      rows={filas}
      rowKey={(f) => f.id}
      actions={(f) => (
        <Link
          href={`/admin/bot/${f.id}`}
          className={adminButtonClasses({ variant: 'secondary', size: 'sm' })}
          aria-label={`Abrir la conversación de ${f.visitorName ?? 'un cliente sin nombre'}`}
        >
          Abrir
          <ChevronRight size={14} aria-hidden="true" />
        </Link>
      )}
    />
  );
}
