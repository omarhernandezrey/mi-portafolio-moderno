'use client';

import { useEffect } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { AdminButton, EmptyState } from '@/components/admin/ui';

export default function AdminError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[admin error boundary]', error);
  }, [error]);

  // Solo el `digest` (identificador opaco para buscar el fallo en los logs);
  // nunca el mensaje ni la traza del error.
  const descripcion = error.digest
    ? `Algo falló al cargar esta sección. Puedes reintentar sin perder la sesión. Referencia: ${error.digest}`
    : 'Algo falló al cargar esta sección. Puedes reintentar sin perder la sesión.';

  return (
    <div role="alert" className="mx-auto w-full max-w-lg py-6 lg:py-10">
      <EmptyState
        icon={<AlertTriangle size={20} className="text-admin-danger" aria-hidden="true" />}
        title="Error en el panel"
        description={descripcion}
        className="break-words"
        action={
          <AdminButton
            variant="primary"
            icon={<RefreshCw size={18} aria-hidden="true" className="shrink-0" />}
            onClick={reset}
          >
            Reintentar
          </AdminButton>
        }
      />
    </div>
  );
}
