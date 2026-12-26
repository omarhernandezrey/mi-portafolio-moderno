import PageHeader from '@/components/admin/ui/PageHeader';
import { Skeleton } from '@/components/admin/ui/Skeleton';

/** Esqueleto de la forma Lista: cabecera, barra de filtros y filas de la tabla. */
export default function CargandoLeads() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4 lg:space-y-5">
      <span className="sr-only">Cargando leads…</span>
      <PageHeader title="Leads" description="Administración y seguimiento de oportunidades comerciales." />
      <div className="flex flex-col gap-2 sm:flex-row">
        <Skeleton className="h-11 w-full sm:flex-1" />
        <Skeleton className="h-11 w-full sm:w-52" />
        <Skeleton className="h-11 w-full sm:w-28" />
      </div>
      <div className="overflow-hidden rounded-card border border-admin-line bg-card-bg shadow-e3">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 border-b border-admin-line/70 px-3.5 py-3.5 last:border-0 lg:flex-row lg:gap-4">
            <Skeleton shape="text" className="w-2/3 lg:flex-1" />
            <Skeleton shape="text" className="w-1/3 lg:flex-1" />
            <Skeleton shape="text" className="hidden lg:block lg:flex-1" />
            <Skeleton shape="text" className="hidden lg:block lg:flex-1" />
          </div>
        ))}
      </div>
    </div>
  );
}
