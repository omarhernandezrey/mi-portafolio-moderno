import React from 'react';
import type { DireccionVariacion } from '@/lib/metrics/series';

export interface ChipVariacionProps {
  direccion: DireccionVariacion;
  /** Texto con signo, p. ej. «+12,4 %». Obligatorio: el color nunca va solo. */
  texto: string;
  /** Contexto de la comparación («frente a los 30 días previos»); tooltip y lectores de pantalla. */
  etiqueta?: string;
  className?: string;
}

const PALABRA: Record<DireccionVariacion, string> = {
  sube: 'Sube',
  baja: 'Baja',
  igual: 'Sin cambio',
  sinBase: 'Sin base de comparación',
};

// Estado, no serie: aquí sí van los tokens `admin-success` / `admin-danger`,
// con la tríada texto + borde al 20 % + fondo al 10 %.
const CLASES: Record<DireccionVariacion, string> = {
  sube: 'text-admin-success bg-admin-success/10 border-admin-success/20',
  baja: 'text-admin-danger bg-admin-danger/10 border-admin-danger/20',
  igual: 'text-text-muted bg-admin-raised border-admin-line',
  sinBase: 'text-text-muted bg-admin-raised border-admin-line',
};

/** Chip ▲/▼ del tablero: triángulo dibujado + texto con signo + palabra para lectores de pantalla. */
export function ChipVariacion({ direccion, texto, etiqueta, className = '' }: ChipVariacionProps) {
  return (
    <span
      data-direccion={direccion}
      title={etiqueta}
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-1 text-3xs font-bold tabular-nums ${CLASES[direccion]} ${className}`}
    >
      {direccion === 'sube' && (
        <svg aria-hidden="true" viewBox="0 0 10 10" width={9} height={9} fill="currentColor">
          <path d="M5 1.5 9 8.5H1Z" />
        </svg>
      )}
      {direccion === 'baja' && (
        <svg aria-hidden="true" viewBox="0 0 10 10" width={9} height={9} fill="currentColor">
          <path d="M5 8.5 1 1.5h8Z" />
        </svg>
      )}
      {(direccion === 'igual' || direccion === 'sinBase') && (
        <svg aria-hidden="true" viewBox="0 0 10 10" width={9} height={9} fill="currentColor">
          <rect x="1.5" y="4" width="7" height="2" rx="1" />
        </svg>
      )}
      <span className="sr-only">{PALABRA[direccion]}: </span>
      {texto}
      {etiqueta && <span className="sr-only"> ({etiqueta})</span>}
    </span>
  );
}
