'use client';

import { useEffect } from 'react';
import { ErrorState } from '@/components/admin/ui';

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
    <div className="mx-auto w-full max-w-lg py-6 lg:py-10">
      <ErrorState
        title="Error en el panel"
        description={descripcion}
        className="break-words"
        onRetry={reset}
      />
    </div>
  );
}
