import { Skeleton } from '@/components/admin/ui/Skeleton';

/**
 * Esqueleto de cualquier vista del panel que no tenga el suyo. No sabe en qué
 * ruta está, así que no afirma nada: ni título ni indicadores. Solo la
 * silueta común a todas —cabecera, una barra de controles y un bloque de
 * contenido— para que el armazón no salte al llegar los datos.
 *
 * La portada tiene su propio esqueleto en `(resumen)/loading.tsx`; las listas
 * con filtros (leads, tickets, facturas, comunidad), el suyo.
 */
export default function CargandoPanel() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4 lg:space-y-5">
      <span className="sr-only">Cargando la vista…</span>

      <div className="space-y-2.5 border-b border-admin-line pb-4">
        <Skeleton className="h-7 w-44 sm:h-8" />
        <Skeleton shape="text" className="w-full max-w-sm" />
      </div>

      <Skeleton className="h-11 w-full sm:w-80" />

      <div className="overflow-hidden rounded-card border border-admin-line bg-card-bg shadow-e3">
        {Array.from({ length: 6 }, (_, i) => (
          <div
            key={i}
            className="flex flex-col gap-2 border-b border-admin-line/70 px-3.5 py-3.5 last:border-0 lg:flex-row lg:gap-4"
          >
            <Skeleton shape="text" className="w-2/3 lg:flex-1" />
            <Skeleton shape="text" className="w-1/3 lg:flex-1" />
            <Skeleton shape="text" className="hidden lg:block lg:flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}
