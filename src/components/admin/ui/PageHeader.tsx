import React from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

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
  /**
   * Vuelta a la vista madre, para las páginas de detalle y de alta. `label`
   * es el nombre de la vista de destino («Leads»): se lee «Volver a Leads».
   */
  back?: { href: string; label: string };
  className?: string;
}

/**
 * Cabecera de vista: título compacto, descripción opcional y acciones a la
 * derecha. En móvil las acciones bajan a su propia fila. Con `back`, una
 * flecha de 44 px a la izquierda del título devuelve a la lista.
 */
export default function PageHeader({
  title,
  description,
  actions,
  back,
  className = '',
}: PageHeaderProps) {
  return (
    <header
      className={`flex flex-col gap-3 border-b border-admin-line pb-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6 ${className}`}
    >
      <div className="flex min-w-0 items-start gap-1">
        {back && (
          <Link
            href={back.href}
            aria-label={`Volver a ${back.label}`}
            className="-ml-2.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-field text-admin-muted transition-colors duration-fast hover:bg-admin-raised/60 hover:text-admin-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <ArrowLeft size={20} aria-hidden="true" className="shrink-0" />
          </Link>
        )}
        <div className="min-w-0">
          <h1
            className={`text-xl font-bold leading-tight tracking-tight text-admin-ink sm:text-2xl ${back ? 'flex min-h-11 items-center' : ''}`}
          >
            {title}
          </h1>
          {description && (
            <div className="mt-1 max-w-2xl text-sm leading-relaxed text-text-muted">
              {description}
            </div>
          )}
        </div>
      </div>
      {actions && (
        <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>
      )}
    </header>
  );
}
