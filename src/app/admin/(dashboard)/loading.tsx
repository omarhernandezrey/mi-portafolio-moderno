import PageHeader from '@/components/admin/ui/PageHeader';
import KpiStrip from '@/components/admin/ui/KpiStrip';
import { Skeleton, SkeletonStatCard } from '@/components/admin/ui/Skeleton';

/**
 * Esqueleto de la portada: cabecera, tira de cinco indicadores, bloque de
 * gráfica (dos tercios + un tercio) y la fila de accesos. Misma estructura
 * que `page.tsx` para que no haya salto de maquetación al llegar los datos.
 */
export default function CargandoResumen() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-4 lg:space-y-5">
      <span className="sr-only">Cargando el resumen del portafolio…</span>
      <PageHeader title="Resumen" description={<Skeleton shape="text" className="w-56" />} />

      <KpiStrip label="Cargando indicadores" columns={5}>
        <SkeletonStatCard className="col-span-2 xl:col-span-1" />
        <SkeletonStatCard />
        <SkeletonStatCard />
        <SkeletonStatCard />
        <SkeletonStatCard />
      </KpiStrip>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 rounded-card border border-admin-line bg-card-bg p-4 shadow-e3 lg:col-span-2">
          <Skeleton shape="text" className="w-40" />
          <Skeleton className="h-48 w-full lg:h-64" />
        </div>
        <div className="space-y-4 rounded-card border border-admin-line bg-card-bg p-4 shadow-e3">
          <Skeleton shape="text" className="w-32" />
          <Skeleton className="h-32 w-full lg:h-64" />
        </div>
      </div>

      <div className="space-y-3 rounded-card border border-admin-line bg-card-bg p-4 shadow-e3">
        <Skeleton shape="text" className="w-36" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      </div>
    </div>
  );
}
