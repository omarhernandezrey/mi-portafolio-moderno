'use client';

import React from 'react';
import { cn } from '@/lib/utils';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
}

export interface SegmentedProps<T extends string | number> {
  /** Nombre accesible del grupo, p. ej. «Ventana de tiempo». */
  ariaLabel: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * Selector segmentado: 2 a 5 opciones excluyentes de un mismo eje (ventana de
 * tiempo, vista). Para más opciones o con etiquetas largas, `Tabs` o `Select`.
 *
 * Cada segmento mide 44 px al tacto. Con puntero fino (ratón, trackpad) baja a
 * 28 px: una tablet táctil a 1024 px conserva los 44, cosa que un breakpoint
 * de ancho no garantiza.
 */
export function Segmented<T extends string | number>({ ariaLabel, options, value, onChange, className }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn('inline-flex shrink-0 items-center gap-0.5 rounded-field border border-admin-line bg-admin-surface p-0.5', className)}
    >
      {options.map((opcion) => {
        const activa = opcion.value === value;
        return (
          <button
            key={String(opcion.value)}
            type="button"
            aria-pressed={activa}
            onClick={() => onChange(opcion.value)}
            className={cn(
              // Por debajo de 475 px el relleno baja a 8: con 12, cuatro
              // segmentos («Baja · Media · Alta · Urgente») miden 268 px y a
              // 320 se salían 14 px de la tarjeta.
              'inline-flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-chip px-2 font-mono-label text-kicker transition-colors duration-fast xs:px-3',
              '[@media(pointer:fine)]:min-h-7 [@media(pointer:fine)]:min-w-10 [@media(pointer:fine)]:px-2.5',
              'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary',
              activa
                ? 'bg-primary/15 text-admin-ink ring-1 ring-inset ring-primary/45'
                : 'text-text-muted hover:bg-admin-raised hover:text-admin-ink',
            )}
          >
            {opcion.label}
          </button>
        );
      })}
    </div>
  );
}
