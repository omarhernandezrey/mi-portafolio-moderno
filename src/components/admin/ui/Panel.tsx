import React, { useId } from 'react';

export interface PanelProps {
  title: string;
  description?: React.ReactNode;
  /** Controles de la cabecera: un selector de vista, un botón, un enlace. */
  actions?: React.ReactNode;
  children: React.ReactNode;
  /** Nivel del título en el esquema de la página. */
  level?: 2 | 3;
  /** `none` para contenido que llega al borde: listas con filetes, tablas. */
  padding?: 'none' | 'normal';
  className?: string;
}

/**
 * Panel con barra de título: la unidad con la que se compone una vista del
 * tablero. Una superficie, un filete bajo la cabecera y el contenido debajo.
 *
 * Es una región con nombre, así que el lector de pantalla puede saltar de
 * panel en panel. No se anida dentro de otro panel ni de `AdminCard`: si un
 * bloque necesita subdividirse, se divide con filetes, no con otra tarjeta.
 */
export function Panel({
  title,
  description,
  actions,
  children,
  level = 2,
  padding = 'normal',
  className = '',
}: PanelProps) {
  const id = useId();
  const Titulo = level === 3 ? 'h3' : 'h2';

  return (
    <section
      aria-labelledby={id}
      className={`overflow-hidden rounded-card border border-admin-line bg-card-bg shadow-e3 ${className}`}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-admin-line px-4 py-3 md:px-5">
        <div className="min-w-0">
          <Titulo id={id} className="text-sm font-semibold leading-tight text-admin-ink">
            {title}
          </Titulo>
          {description && (
            <p className="mt-1 text-xs leading-relaxed text-text-muted">{description}</p>
          )}
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={padding === 'none' ? '' : 'p-4 md:p-5'}>{children}</div>
    </section>
  );
}
