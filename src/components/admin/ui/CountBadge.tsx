import React from 'react';
import { cn } from '@/lib/utils';

export interface CountBadgeProps {
  count: number;
  /** Lo que oye un lector de pantalla en lugar de la cifra: «3 conversaciones sin leer». */
  label: string;
  /** Por encima se muestra «{max}+». */
  max?: number;
  className?: string;
}

/** Contador «sin leer»: mismo tono que `EtiquetaNoLeida`. No pinta nada si no hay pendientes. */
export function CountBadge({ count, label, max = 99, className }: CountBadgeProps) {
  if (!Number.isFinite(count) || count <= 0) return null;
  return (
    <span
      className={cn(
        'inline-flex min-w-5 items-center justify-center rounded-chip border border-primary/30 bg-primary/10 px-1.5 py-0.5 font-mono text-2xs font-semibold leading-none tabular-nums text-primary',
        className
      )}
    >
      <span aria-hidden="true">{count > max ? `${max}+` : count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
