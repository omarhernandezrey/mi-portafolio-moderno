import React from 'react';

interface PageHeaderProps {
  /**
   * @deprecated No se pinta. El contexto de la página (área y sección) lo da
   * la barra superior del panel; repetirlo como rótulo sobre el título era
   * ruido. Se conserva la prop para no romper a las vistas que la pasan.
   */
  overline?: string;
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Cabecera de vista: título compacto, descripción opcional y acciones a la
 * derecha. En móvil las acciones bajan a su propia fila.
 */
export default function PageHeader({
  title,
  description,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 border-b border-admin-line pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 ${className}`}
    >
      <div className="min-w-0">
        <h1 className="text-xl font-bold leading-tight tracking-tight text-admin-ink sm:text-2xl">
          {title}
        </h1>
        {description && (
          <div className="mt-1 max-w-2xl text-sm leading-relaxed text-text-muted">
            {description}
          </div>
        )}
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
