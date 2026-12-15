import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { clientEnv } from '@/config/env';
import { Flame, GitCommit } from 'lucide-react';
import StatCard from '@/components/admin/ui/StatCard';
import AdminCard from '@/components/admin/ui/AdminCard';
import { ActividadTradingChart } from '@/components/admin/metrics/ActividadTradingChart';
import { VelasSemanalesChart } from '@/components/admin/metrics/VelasSemanalesChart';
import { ContributionHeatmap } from '@/components/admin/metrics/ContributionHeatmap';
import { LanguagesBarChart } from '@/components/admin/metrics/LanguagesBarChart';
import { RepoCommitsBarChart } from '@/components/admin/metrics/RepoCommitsBarChart';
import { formatearVariacion, sumarCommits } from '@/lib/metrics/series';
import type { LenguajeAgregado, SerieDiaria } from '@/lib/metrics/github-summary';

// Laboratorio SOLO de desarrollo: muestra las gráficas del panel con datos de
// PRUEBA para poder revisarlas sin sesión de administrador. En producción 404.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

function serieDePrueba(dias: number, hasta: string): SerieDiaria[] {
  const fin = new Date(`${hasta}T00:00:00Z`);
  return Array.from({ length: dias }, (_, i) => {
    const f = new Date(fin);
    f.setUTCDate(f.getUTCDate() - (dias - 1 - i));
    const semana = f.getUTCDay() === 0 || f.getUTCDay() === 6 ? 0.4 : 1;
    return { fecha: f.toISOString().slice(0, 10), commits: Math.round(((i * 37 + 11) % 9) * semana * (1 + i / dias)) };
  });
}

const LENGUAJES: LenguajeAgregado[] = [
  ['TypeScript', 52], ['JavaScript', 14], ['CSS', 9], ['Python', 8], ['HTML', 5], ['Shell', 4], ['PLpgSQL', 3], ['Go', 2], ['Rust', 2], ['Lua', 1],
].map(([lenguaje, p]) => ({ lenguaje: lenguaje as string, bytes: (p as number) * 10_000, porcentaje: p as number }));

export default function AdminLabPage() {
  if (!clientEnv.IS_DEV) notFound();

  const anual = serieDePrueba(365, '2026-12-15');
  const reciente = anual.slice(-90);
  const ult30 = sumarCommits(reciente, 30);
  const ant30 = sumarCommits(reciente.slice(0, 60), 30);
  const variacion = ant30 > 0 ? ((ult30 - ant30) / ant30) * 100 : null;

  return (
    <div className="admin-root contents">
      <div className="admin-shell min-h-dvh p-4 lg:p-8">
        <p className="mb-4 rounded-field border border-dashed border-admin-line px-3 py-2 text-xs font-bold text-admin-ink">
          LABORATORIO DE DESARROLLO — todos los datos son de PRUEBA, no son métricas reales.
        </p>
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard
              className="sm:col-span-2"
              size="featured"
              enVivo
              title="COMMITS, ÚLTIMOS 30 DÍAS (PRUEBA)"
              value={String(ult30)}
              icon={<GitCommit size={18} />}
              trend={variacion === null ? undefined : { value: formatearVariacion(variacion, 'es-CO'), direction: variacion >= 0 ? 'up' : 'down' }}
              description="Comparado con los 30 días anteriores."
              sparkline={reciente.slice(-14).map((d) => d.commits)}
            />
            <StatCard title="RACHA ACTUAL (PRUEBA)" value="6 días" icon={<Flame size={18} />} color="neutral" description="Racha máxima registrada: 21 días." />
            <StatCard title="REPOSITORIOS ACTIVOS (PRUEBA)" value="7" color="neutral" description="De 12 repositorios capturados en total." />
          </div>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <AdminCard padding="normal" className="lg:col-span-2">
              <ActividadTradingChart data={reciente} variacion30={variacion} />
            </AdminCard>
            <AdminCard padding="normal" className="lg:col-span-2">
              <VelasSemanalesChart data={reciente} />
            </AdminCard>
            <AdminCard padding="normal" className="lg:order-2">
              <LanguagesBarChart data={LENGUAJES} />
            </AdminCard>
            <AdminCard padding="normal" className="lg:order-1">
              <RepoCommitsBarChart
                data={[
                  { repo: 'prueba/portafolio', commits: 41 },
                  { repo: 'prueba/robot-tablet', commits: 23 },
                  { repo: 'prueba/api-leads', commits: 12 },
                  { repo: 'prueba/scripts', commits: 5 },
                ]}
              />
            </AdminCard>
            <AdminCard padding="normal" className="lg:order-3 lg:col-span-2">
              <ContributionHeatmap data={anual} />
            </AdminCard>
          </div>
        </div>
      </div>
    </div>
  );
}
