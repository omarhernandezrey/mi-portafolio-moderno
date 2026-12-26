'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import EmptyState from './EmptyState';
import { AdminButton } from './AdminButton';

interface ErrorStateProps {
  title?: string;
  description?: string;
  /**
   * Qué hace «Reintentar». Sin ella recarga la página entera, que es lo único
   * posible en una página servidor. Una página cliente pasa su `cargar()` y la
   * frontera de error, su `reset`.
   */
  onRetry?: () => void;
  className?: string;
}

/**
 * Un fallo real de lectura no puede pintarse igual que «no hay resultados
 * todavía»: eso es un dato falso. Este aviso es el único estado de error de
 * una vista, con el mismo aspecto en páginas servidor, páginas cliente y la
 * frontera de error del panel.
 *
 * `role="alert"`: cuando el fallo llega tras una carga en cliente, se anuncia.
 */
export default function ErrorState({
  title = 'No se pudo cargar esta información',
  description = 'Hubo un problema al consultar los datos. Intenta de nuevo en unos segundos.',
  onRetry,
  className,
}: ErrorStateProps) {
  return (
    <div role="alert">
      <EmptyState
        icon={<AlertTriangle size={20} aria-hidden="true" className="shrink-0 text-admin-danger" />}
        title={title}
        description={description}
        className={className}
        action={
          <AdminButton
            size="sm"
            icon={<RefreshCw size={18} aria-hidden="true" className="shrink-0" />}
            onClick={onRetry ?? (() => window.location.reload())}
          >
            Reintentar
          </AdminButton>
        }
      />
    </div>
  );
}
