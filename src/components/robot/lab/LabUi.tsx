'use client';

import type { ReactNode } from 'react';

export const BTN =
  'min-h-[44px] rounded-lg border border-primary/40 bg-secondary-bg px-3 py-2 text-sm text-text-main ' +
  'transition-colors hover:bg-primary/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 ' +
  'focus-visible:outline-primary';
export const BTN_ACTIVO = 'bg-primary/30 border-primary';

export function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section aria-label={titulo} className="rounded-xl border border-primary/20 bg-card-bg p-3">
      <h2 className="mb-2 text-sm font-semibold text-primary">{titulo}</h2>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

export function Deslizador({
  etiqueta,
  valor,
  onChange,
  min = 0,
  max = 1,
}: {
  etiqueta: string;
  valor: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <label className="flex min-h-[44px] w-full items-center gap-3 text-sm text-text-main sm:w-auto">
      <span className="min-w-[8rem]">{etiqueta}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={0.01}
        value={valor}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-11 flex-1 bg-transparent accent-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary sm:w-40"
      />
      <span className="w-10 text-right tabular-nums text-text-muted">{valor.toFixed(2)}</span>
    </label>
  );
}
