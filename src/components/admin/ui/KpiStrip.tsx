import React from 'react';

type Columnas = 2 | 3 | 4 | 5 | 6;

interface KpiStripProps {
  children: React.ReactNode;
  /** Nombre accesible de la cinta («Indicadores del portafolio»…). */
  label: string;
  /** Columnas en escritorio. En móvil siempre son dos. */
  columns?: Columnas;
  className?: string;
}

const COLUMNAS: Record<Columnas, string> = {
  2: 'grid-cols-2',
  3: 'grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-2 lg:grid-cols-4',
  5: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-5',
  6: 'grid-cols-2 md:grid-cols-3 xl:grid-cols-6',
};

/**
 * Cinta de indicadores: los KPI de cabecera de una vista como una sola
 * superficie dividida por filetes de 1px, no como tarjetas sueltas. Así se
 * leen como una fila de datos comparables.
 *
 * Los hijos son `StatCard`; la cinta les quita borde, radio y sombra propios.
 * Un hijo puede ocupar dos columnas con `className="col-span-2"`.
 *
 * Los filetes son el borde inferior y derecho de cada celda; el margen
 * negativo de la rejilla esconde los del borde exterior. Con una fila
 * incompleta el hueco queda en el color de la superficie, no en el del filete.
 */
export default function KpiStrip({ children, label, columns = 4, className = '' }: KpiStripProps) {
  return (
    <section
      aria-label={label}
      className={`overflow-hidden rounded-card border border-admin-line bg-card-bg shadow-e3 ${className}`}
    >
      <div
        className={`-mb-px -mr-px grid ${COLUMNAS[columns]} [&>*]:rounded-none [&>*]:border-0 [&>*]:border-b [&>*]:border-r [&>*]:border-admin-line [&>*]:bg-transparent [&>*]:shadow-none`}
      >
        {children}
      </div>
    </section>
  );
}
