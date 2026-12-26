'use client';

import React from 'react';
import Link from 'next/link';
import { CloseButton, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { Bell } from 'lucide-react';
import { CountBadge } from '@/components/admin/ui';
import { etiquetaCampana, type AvisosPanel } from '@/lib/admin/avisosPanel';
import { fechaHora } from '@/lib/admin/fechaHora';
import { cn } from '@/lib/utils';

export interface CampanaAvisosProps {
  avisos: AvisosPanel | null;
  /** Falló el último sondeo; `avisos` conserva lo último bueno. */
  fallo?: boolean;
  /** Barra de escritorio: botón de 36 px (44 px con puntero grueso) sobre `admin-bg`. */
  denso?: boolean;
}

// El panel recorta su contenido: el contorno de foco va hacia dentro para que no quede cortado.
const FOCO_INTERNO = 'focus-visible:-outline-offset-2';

/**
 * Campana de avisos del armazón. Vive fuera de `AdminNav` (un componente
 * definido dentro se remontaría en cada render) y no decide nada: cuentas,
 * textos y plurales salen de `avisosPanel.ts`.
 *
 * El panel va en portal (Headless UI con `anchor`), fuera del armazón: por eso
 * lleva `admin-shell`, igual que `RowActionsMenu`. Teclado, foco y Escape los
 * resuelve Headless UI.
 */
export default function CampanaAvisos({ avisos, fallo = false, denso = false }: CampanaAvisosProps) {
  const sinDatos = avisos === null;
  const sinAvisos = avisos !== null && avisos.avisos.length === 0;

  return (
    <Popover className="relative shrink-0">
      <PopoverButton
        aria-label={etiquetaCampana(avisos)}
        className={cn(
          'relative flex shrink-0 items-center justify-center rounded-field text-text-muted transition-colors hover:bg-admin-raised/60 hover:text-admin-ink data-[open]:bg-admin-raised data-[open]:text-admin-ink',
          denso ? 'h-9 w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11' : 'h-11 w-11',
        )}
      >
        <Bell size={denso ? 18 : 20} aria-hidden="true" />
        {/* Fondo opaco igual al de la barra: el distintivo es translúcido y dejaría ver el icono. */}
        <span
          className={cn(
            'pointer-events-none absolute right-0.5 top-0.5 rounded-chip',
            denso ? 'bg-admin-bg' : 'bg-admin-surface',
          )}
        >
          <CountBadge count={avisos?.total ?? 0} label="avisos pendientes" />
        </span>
      </PopoverButton>

      <PopoverPanel
        anchor="bottom end"
        transition
        className="admin-shell z-100 w-80 max-w-[calc(100vw-1rem)] origin-top-right overflow-hidden rounded-field border border-admin-line !bg-admin-raised shadow-e4 outline-none [--anchor-gap:6px] [--anchor-padding:8px] transition duration-100 ease-out data-[closed]:scale-95 data-[closed]:opacity-0"
      >
        <p className="px-3 pb-1 pt-3 text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">Avisos</p>

        {sinDatos && (
          <p className="px-3 pb-3 text-label text-text-muted">
            {fallo ? 'No se pudieron cargar los avisos.' : 'Cargando avisos…'}
          </p>
        )}
        {avisos !== null && fallo && (
          <p role="status" className="px-3 pb-2 text-label text-admin-warning">
            No se pudo actualizar; se muestra lo último cargado.
          </p>
        )}
        {sinAvisos && <p className="px-3 pb-3 text-label text-text-muted">Sin avisos pendientes.</p>}

        {avisos !== null && !sinAvisos && (
          <ul role="list" className="max-h-[min(24rem,60dvh)] overflow-y-auto">
            {avisos.avisos.map((aviso) => (
              <li key={aviso.clave}>
                <CloseButton
                  as={Link}
                  href={aviso.href}
                  className={cn(
                    'flex min-h-11 flex-col justify-center gap-0.5 px-3 py-2 transition-colors hover:bg-admin-line/70',
                    FOCO_INTERNO,
                  )}
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-label font-semibold text-admin-ink">{aviso.titulo}</span>
                    <span className="shrink-0 font-mono text-2xs tabular-nums text-text-muted">
                      {fechaHora(aviso.fecha)}
                    </span>
                  </span>
                  <span className="min-w-0 truncate text-label text-text-muted">{aviso.detalle}</span>
                </CloseButton>
              </li>
            ))}
          </ul>
        )}

        {avisos?.hayMas && (
          <p className="px-3 py-2 text-2xs text-text-muted">
            Se muestran los {avisos.avisos.length} más recientes de {avisos.total}.
          </p>
        )}

        {avisos !== null && (
          <div className="flex flex-wrap border-t border-admin-line">
            {avisos.conversacionesSinLeer !== null && (
              <CloseButton
                as={Link}
                href="/admin/bot"
                className={cn(
                  'flex min-h-11 items-center px-3 text-label font-medium text-primary transition-colors hover:bg-admin-line/70',
                  FOCO_INTERNO,
                )}
              >
                Ver conversaciones
              </CloseButton>
            )}
            <CloseButton
              as={Link}
              href="/admin/leads?status=new"
              className={cn(
                'flex min-h-11 items-center px-3 text-label font-medium text-primary transition-colors hover:bg-admin-line/70',
                FOCO_INTERNO,
              )}
            >
              Ver leads nuevos
            </CloseButton>
          </div>
        )}
      </PopoverPanel>
    </Popover>
  );
}
