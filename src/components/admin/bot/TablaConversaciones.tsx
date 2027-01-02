'use client';

/**
 * Lista de conversaciones del bot: tarjetas a 375 px y tabla desde `lg`
 * (la resuelve `DataTable`). Cada fila abre el detalle.
 */
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { DataTable, adminButtonClasses, type Column } from '@/components/admin/ui';
import type { FilaConversacion } from '@/lib/bot/admin';
import { EtiquetaEstado, EtiquetaNoLeida, EtiquetaPrueba, EtiquetaTemperatura, fechaHora } from './etiquetas';

const COLUMNAS: readonly Column<FilaConversacion>[] = [
  {
    id: 'cliente',
    header: 'Cliente',
    mobile: 'primary',
    cell: (f) => (
      <span className="flex min-w-0 items-center gap-2">
        <span className="truncate font-semibold text-admin-ink">{f.visitorName ?? 'Sin nombre'}</span>
        {f.noLeida && <EtiquetaNoLeida />}
        {f.esPrueba && <EtiquetaPrueba />}
      </span>
    ),
  },
  { id: 'hora', header: 'Último mensaje', mobile: 'meta', cell: (f) => <span className="admin-num">{fechaHora(f.ultimoMensajeAt ?? f.createdAt)}</span> },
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

export default function TablaConversaciones({
  filas,
  footer,
}: {
  filas: readonly FilaConversacion[];
  footer?: React.ReactNode;
}) {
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
          <ChevronRight size={16} aria-hidden="true" className="shrink-0" />
        </Link>
      )}
      footer={footer}
    />
  );
}
