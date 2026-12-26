import React from 'react';
import Link from 'next/link';
import { AlertTriangle, ChevronRight, Flame, FolderKanban, Gauge, GitCommit, Users, type LucideIcon } from 'lucide-react';
import { AdminCard, KpiStrip, StatCard } from '@/components/admin/ui';
import { ActividadTradingChart } from '@/components/admin/metrics/ActividadTradingChart';
import { VelasSemanalesChart } from '@/components/admin/metrics/VelasSemanalesChart';
import { ContributionHeatmap } from '@/components/admin/metrics/ContributionHeatmap';
import { LanguagesBarChart } from '@/components/admin/metrics/LanguagesBarChart';
import { RepoCommitsBarChart } from '@/components/admin/metrics/RepoCommitsBarChart';
import { decimal } from '@/components/admin/metrics/trading/formato';
import type { ResumenDePortafolio } from '@/lib/metrics/github-summary';
import { direccionDeVariacion, formatearVariacion } from '@/lib/metrics/series';

/** Leads que llegaron desde el sitio este mes y su variación frente al anterior (`null` sin base). */
export interface AlcanceDelSitio {
  esteMes: number;
  delta: number | null;
}

export interface TableroPortafolioProps {
  resumen: ResumenDePortafolio;
  /** `null` cuando la consulta falló: el KPI lo dice en vez de mostrar un cero. */
  alcance: AlcanceDelSitio | null;
}

const DIRECCION_STAT = { sube: 'up', baja: 'down', igual: 'neutral', sinBase: 'neutral' } as const;

/** Variación para el chip de un KPI; `undefined` si no hay base (no se inventa un porcentaje). */
function variacionParaKpi(variacion: number | null): { value: string; direction: 'up' | 'down' | 'neutral' } | undefined {
  if (variacion === null) return undefined;
  return { value: formatearVariacion(variacion, 'es-CO'), direction: DIRECCION_STAT[direccionDeVariacion(variacion)] };
}

const plural = (n: number, uno: string, varios: string) => (n === 1 ? uno : varios);

/**
 * Tablero de la portada del panel: una cinta con los cinco indicadores y, debajo,
 * la gráfica principal con su carril lateral (repositorios y lenguajes), como
 * un terminal de mercado. Solo presenta: recibe el resumen ya calculado, así
 * la página real y el laboratorio de desarrollo pintan la misma composición.
 *
 * En móvil el orden es gráfica, velas, lenguajes, repositorios y mapa; en
 * escritorio el carril acompaña a cada gráfica (`lg:order-*`).
 */
export function TableroPortafolio({ resumen, alcance }: TableroPortafolioProps) {
  const sparkline = resumen.actividadReciente.slice(-14).map((d) => d.commits);

  return (
    <div className="space-y-4">
      <KpiStrip label="Indicadores del portafolio" columns={5}>
        <StatCard
          className="col-span-2 xl:col-span-1"
          title="Commits, últimos 30 días"
          value={String(resumen.commitsUltimos30Dias)}
          icon={<GitCommit />}
          trend={variacionParaKpi(resumen.variacionCommits30Dias)}
          description={
            resumen.variacionCommits30Dias === null
              ? 'Sin actividad en los 30 días anteriores para comparar.'
              : 'frente a los 30 días anteriores'
          }
          sparkline={sparkline}
        />
        <StatCard
          title="Racha actual"
          value={`${resumen.rachaActual} ${plural(resumen.rachaActual, 'día', 'días')}`}
          icon={<Flame />}
          color="neutral"
          description={`Máxima registrada: ${resumen.rachaMaxima} ${plural(resumen.rachaMaxima, 'día', 'días')}.`}
        />
        <StatCard
          title="Repositorios activos"
          value={String(resumen.reposActivos)}
          icon={<FolderKanban />}
          color="neutral"
          description={`De ${resumen.totalRepos} ${plural(resumen.totalRepos, 'capturado', 'capturados')} en total.`}
        />
        <StatCard
          title="Lenguaje principal"
          value={resumen.lenguajePrincipal?.lenguaje ?? 'Sin datos'}
          icon={<Gauge />}
          color="neutral"
          description={
            resumen.lenguajePrincipal
              ? `${decimal(resumen.lenguajePrincipal.porcentaje)} % de los bytes agregados.`
              : 'El cron guarda bytes por lenguaje; aparecerá en la próxima corrida.'
          }
        />
        <StatCard
          title="Leads desde el sitio este mes"
          value={alcance ? String(alcance.esteMes) : '—'}
          icon={<Users />}
          color="neutral"
          trend={
            !alcance
              ? undefined
              : alcance.delta === null
                ? { value: 'Sin base', direction: 'neutral', label: 'Primer mes con registros' }
                : variacionParaKpi(alcance.delta)
          }
          description={
            alcance
              ? 'Contacto y calculadora, frente al mes anterior.'
              : 'No se pudo calcular este mes; se reintenta en la próxima carga.'
          }
        />
      </KpiStrip>

      <section aria-labelledby="tablero-actividad" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <h2 id="tablero-actividad" className="sr-only">
          Actividad de ingeniería
        </h2>
        <AdminCard padding="normal" className="lg:order-1 lg:col-span-2">
          <ActividadTradingChart data={resumen.actividadReciente} />
        </AdminCard>
        <AdminCard padding="normal" className="lg:order-3 lg:col-span-2">
          <VelasSemanalesChart data={resumen.actividadReciente} />
        </AdminCard>
        <AdminCard padding="normal" className="lg:order-4">
          <LanguagesBarChart data={resumen.lenguajesOrdenados} />
        </AdminCard>
        <AdminCard padding="normal" className="lg:order-2">
          <RepoCommitsBarChart data={resumen.commitsPorRepositorio} />
        </AdminCard>
        <AdminCard padding="normal" className="lg:order-5 lg:col-span-3">
          <ContributionHeatmap data={resumen.actividadAnual} />
        </AdminCard>
      </section>
    </div>
  );
}

export interface ModuloDelPortafolio {
  nombre: string;
  href: string;
  icono: LucideIcon;
  /** Qué se gestiona ahí, en una frase. */
  detalle: string;
  /** Conteo real de la tabla; `null` u omitido si no se pudo leer o no aplica. */
  total?: number | null;
  /** Unidad del conteo en singular y plural («proyecto», «proyectos»). */
  unidad?: readonly [string, string];
}

export interface SenalesDeNegocio {
  leadsNuevos: number;
  ticketsUrgentes: number;
}

export interface AccesosPortafolioProps {
  modulos: readonly ModuloDelPortafolio[];
  /** `null` si alguna consulta falló: el bloque de Negocio no se pinta. */
  senales: SenalesDeNegocio | null;
}

const FILA =
  'group flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors duration-fast hover:bg-admin-raised/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary md:px-5';

const FLECHA = 'shrink-0 text-text-muted transition-transform duration-fast group-hover:translate-x-0.5';

/**
 * Pie de la portada: el contenido que se edita desde el panel, como una lista
 * de filas (no una rejilla de tarjetas), y las dos señales de Negocio que
 * merecen un vistazo desde aquí.
 */
export function AccesosPortafolio({ modulos, senales }: AccesosPortafolioProps) {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <AdminCard padding="none" className={senales ? 'lg:col-span-2' : 'lg:col-span-3'}>
        <section aria-labelledby="accesos-contenido">
          <h2 id="accesos-contenido" className="border-b border-admin-line px-4 py-3 text-sm font-bold text-admin-ink md:px-5">
            Contenido del portafolio
          </h2>
          <ul className="divide-y divide-admin-line">
            {modulos.map((modulo) => {
              const Icono = modulo.icono;
              const conteo =
                typeof modulo.total === 'number' && modulo.unidad ? { total: modulo.total, unidad: modulo.unidad } : null;
              return (
                <li key={modulo.href}>
                  <Link href={modulo.href} className={FILA}>
                    <Icono size={20} aria-hidden="true" className="shrink-0 text-text-muted" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-admin-ink">{modulo.nombre}</span>
                      <span className="block text-xs leading-relaxed text-text-muted">{modulo.detalle}</span>
                    </span>
                    {conteo && (
                      <span className="shrink-0 text-right text-xs text-text-muted">
                        <span className="admin-num text-sm font-semibold text-admin-ink">{conteo.total}</span>{' '}
                        {plural(conteo.total, conteo.unidad[0], conteo.unidad[1])}
                      </span>
                    )}
                    <ChevronRight size={18} aria-hidden="true" className={FLECHA} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </AdminCard>

      {senales && (
        <AdminCard padding="none" className="lg:self-start">
          <section aria-labelledby="accesos-negocio">
            <h2 id="accesos-negocio" className="border-b border-admin-line px-4 py-3 text-sm font-bold text-admin-ink md:px-5">
              Mientras tanto en Negocio
            </h2>
            <ul className="divide-y divide-admin-line">
              <li>
                <Link href="/admin/leads" className={FILA}>
                  <span className="admin-num w-9 shrink-0 text-lg font-semibold text-admin-ink">{senales.leadsNuevos}</span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-admin-ink">
                    {plural(senales.leadsNuevos, 'lead nuevo este mes', 'leads nuevos este mes')}
                  </span>
                  <ChevronRight size={18} aria-hidden="true" className={FLECHA} />
                </Link>
              </li>
              <li>
                <Link href="/admin/tickets" className={FILA}>
                  <span
                    className={`admin-num w-9 shrink-0 text-lg font-semibold ${senales.ticketsUrgentes > 0 ? 'text-admin-warning' : 'text-admin-ink'}`}
                  >
                    {senales.ticketsUrgentes}
                  </span>
                  <span className="min-w-0 flex-1 text-sm font-medium text-admin-ink">
                    {plural(senales.ticketsUrgentes, 'ticket urgente', 'tickets urgentes')}
                  </span>
                  {senales.ticketsUrgentes > 0 && (
                    <AlertTriangle size={18} aria-hidden="true" className="shrink-0 text-admin-warning" />
                  )}
                  <ChevronRight size={18} aria-hidden="true" className={FLECHA} />
                </Link>
              </li>
            </ul>
          </section>
        </AdminCard>
      )}
    </div>
  );
}
