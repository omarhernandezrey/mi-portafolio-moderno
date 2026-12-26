import React from 'react';

export interface DetailItem {
  label: string;
  /** `null`, `undefined` o cadena vacía se pintan como «Sin dato». */
  value: React.ReactNode;
}

export interface DetailListProps {
  items: readonly DetailItem[];
  className?: string;
}

const AUSENTE = 'Sin dato';

function estaAusente(valor: React.ReactNode): boolean {
  return valor === null || valor === undefined || valor === '' || valor === false;
}

/**
 * Ficha de datos de un registro: rótulo a la izquierda y valor a la derecha,
 * una fila por dato y un filete entre filas. Es la lectura de «hoja de
 * especificaciones» de las vistas de detalle.
 *
 * Un dato que no existe se dice («Sin dato»); nunca se deja el hueco ni se
 * rellena con un valor supuesto. Las cifras se pasan ya formateadas y, si se
 * comparan en columna, con la clase `admin-num`.
 */
export function DetailList({ items, className = '' }: DetailListProps) {
  return (
    <dl className={`divide-y divide-admin-line ${className}`}>
      {items.map((item, i) => {
        const ausente = estaAusente(item.value);
        return (
          <div key={`${i}-${item.label}`} className="flex items-baseline justify-between gap-4 px-4 py-2.5 md:px-5">
            <dt className="shrink-0 text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">
              {item.label}
            </dt>
            <dd
              className={`min-w-0 break-words text-right text-sm ${ausente ? 'text-text-muted' : 'font-medium text-admin-ink'}`}
            >
              {ausente ? AUSENTE : item.value}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
