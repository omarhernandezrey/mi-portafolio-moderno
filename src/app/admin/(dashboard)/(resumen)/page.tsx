import React from 'react';
import { Activity, Briefcase, CalendarDays, FolderKanban, Gauge, GraduationCap, LayoutGrid } from 'lucide-react';
import { PageHeader, EmptyState, ErrorState } from '@/components/admin/ui';
import AdminCard from '@/components/admin/ui/AdminCard';
import { AdminButtonLink } from '@/components/admin/ui/AdminButton';
import { supabaseServer } from '@/lib/supabaseServer';
import { hoyEnBogota } from '@/lib/github';
import { calcularResumenDePortafolio } from '@/lib/metrics/github-summary';
import { obtenerUltimasMetricasPorRepo } from '@/lib/metrics/github-metrics-query';
import { getAdminRole } from '@/lib/admin/auth';
import type { AdminRole } from '@/lib/admin/roles';
import { filtroLeadsVisibles } from '@/lib/admin/leadsVisibles';
import { FUENTES_DEL_SITIO, bogotaStartOfMonth, calcularVariacionMensual } from '@/lib/admin/alcanceDelSitio';
import {
  AccesosPortafolio,
  TableroPortafolio,
  type AlcanceDelSitio,
  type ModuloDelPortafolio,
  type SenalesDeNegocio,
} from '@/components/admin/portfolio/TableroPortafolio';

export const dynamic = 'force-dynamic';

/**
 * `soloPublicados`: `portfolio_projects` acumula, junto a los proyectos
 * reales, los borradores que el sync de GitHub propone solo (T-21, nunca se
 * publican solos) — 77 de las 99 filas de hoy lo son. Contarlas todas aquí
 * diría «99 proyectos» cuando de verdad hay 22; el resumen cuenta lo real.
 */
async function contarFilas(tabla: string, soloPublicados = false): Promise<number | null> {
  let query = supabaseServer.from(tabla).select('*', { count: 'exact', head: true });
  if (soloPublicados) query = query.eq('is_published', true);
  const { count, error } = await query;
  if (error) {
    console.error(`[admin/portafolio] ${tabla}: ${error.message}`);
    return null;
  }
  return count ?? 0;
}

async function contarLeads(desde: Date, hasta?: Date): Promise<number | null> {
  let query = supabaseServer
    .from('leads')
    .select('*', { count: 'exact', head: true })
    .in('source', FUENTES_DEL_SITIO)
    .gte('created_at', desde.toISOString());
  if (hasta) query = query.lt('created_at', hasta.toISOString());
  const { count, error } = await query;
  if (error) {
    console.error(`[admin/portafolio] leads (alcance del sitio): ${error.message}`);
    return null;
  }
  return count ?? 0;
}

/**
 * Quinto KPI (T-27): cuántos leads llegan de verdad desde el sitio público
 * este mes, comparado con el anterior. `leadsDelta === null` cuando el mes
 * anterior no tiene base para comparar (no se inventa un porcentaje).
 */
async function obtenerAlcanceDelSitio(): Promise<AlcanceDelSitio | null> {
  const inicioMesActual = bogotaStartOfMonth(0);
  const inicioMesAnterior = bogotaStartOfMonth(1);
  const [esteMes, mesAnterior] = await Promise.all([
    contarLeads(inicioMesActual),
    contarLeads(inicioMesAnterior, inicioMesActual),
  ]);
  if (esteMes === null || mesAnterior === null) return null;
  return { esteMes, delta: calcularVariacionMensual(esteMes, mesAnterior) };
}

/**
 * Franja de Negocio (T-27): dos señales, no veinte consultas — el dashboard
 * de portafolio solo necesita decir «hay algo pendiente», no reconstruir el
 * resumen completo de `negocio/page.tsx` (eso sigue siendo su propia vista).
 */
async function obtenerSenalesDeNegocio(role: AdminRole): Promise<SenalesDeNegocio | null> {
  const inicioMes = bogotaStartOfMonth(0);
  let consultaLeads = supabaseServer
    .from('leads')
    .select('*', { count: 'exact', head: true })
    .gte('created_at', inicioMes.toISOString());
  const filtroLeads = filtroLeadsVisibles(role);
  if (filtroLeads) consultaLeads = consultaLeads.or(filtroLeads);
  const [{ count: leadsNuevos, error: errorLeads }, { count: ticketsUrgentes, error: errorTickets }] =
    await Promise.all([
      consultaLeads,
      supabaseServer
        .from('tickets')
        .select('*', { count: 'exact', head: true })
        .neq('status', 'closed')
        .in('priority', ['high', 'urgent']),
    ]);
  if (errorLeads || errorTickets) {
    console.error(`[admin/portafolio] señales de negocio: ${errorLeads?.message ?? errorTickets?.message}`);
    return null;
  }
  return { leadsNuevos: leadsNuevos ?? 0, ticketsUrgentes: ticketsUrgentes ?? 0 };
}

/**
 * Módulos de contenido con pantalla de edición propia. Los que tienen `tabla`
 * muestran su conteo real; los demás solo dicen qué se gestiona ahí (una
 * pantalla con varias tablas no se resume en una cifra inventada).
 */
const MODULOS_CON_CONTEO = [
  {
    tabla: 'portfolio_projects',
    soloPublicados: true,
    icono: FolderKanban,
    nombre: 'Proyectos',
    unidad: ['proyecto', 'proyectos'],
    href: '/admin/proyectos',
    detalle: 'Crea, edita, publica y reordena los proyectos del sitio.',
  },
  {
    tabla: 'portfolio_skills',
    soloPublicados: false,
    icono: Gauge,
    nombre: 'Skills',
    unidad: ['skill', 'skills'],
    href: '/admin/skills',
    detalle: 'Crea, edita, publica y reordena las skills.',
  },
] as const;

const MODULOS_SIN_CONTEO: readonly ModuloDelPortafolio[] = [
  {
    icono: GraduationCap,
    nombre: 'Educación',
    href: '/admin/educacion',
    detalle: 'Categorías de formación, cursos e insignias destacadas.',
  },
  {
    icono: LayoutGrid,
    nombre: 'Contenido',
    href: '/admin/contenido',
    detalle: 'Servicios, tecnologías, timeline e intereses del perfil.',
  },
];

export default async function PortafolioDashboardPage() {
  const currentDate = new Date().toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Bogota',
  });
  // El rol va antes de consultar y falla cerrado: sin rol se trata como viewer.
  const role = (await getAdminRole()) ?? 'viewer';
  const [conteos, filasMetricas, alcanceDelSitio, senalesDeNegocio] = await Promise.all([
    Promise.all(MODULOS_CON_CONTEO.map((m) => contarFilas(m.tabla, m.soloPublicados))),
    obtenerUltimasMetricasPorRepo(supabaseServer),
    obtenerAlcanceDelSitio(),
    obtenerSenalesDeNegocio(role),
  ]);

  const errorMetricas = filasMetricas === null;
  const resumen = filasMetricas ? calcularResumenDePortafolio(filasMetricas, hoyEnBogota()) : null;
  const hayMetricas = resumen !== null && resumen.totalRepos > 0;

  const [totalProyectos, totalSkills] = conteos;
  const descripcionAlcance =
    totalProyectos !== null && totalSkills !== null
      ? `${totalProyectos} ${totalProyectos === 1 ? 'proyecto publicado' : 'proyectos publicados'} · ${totalSkills} ${totalSkills === 1 ? 'skill' : 'skills'}`
      : null;

  const modulos: ModuloDelPortafolio[] = [
    ...MODULOS_CON_CONTEO.map((m, i) => ({
      nombre: m.nombre,
      href: m.href,
      icono: m.icono,
      detalle: m.detalle,
      total: conteos[i],
      unidad: m.unidad,
    })),
    ...MODULOS_SIN_CONTEO,
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Resumen"
        description={
          <span className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
            <span className="inline-flex items-center gap-2">
              <CalendarDays size={16} aria-hidden="true" className="shrink-0 text-text-muted" />
              {currentDate.charAt(0).toUpperCase() + currentDate.slice(1)}
            </span>
            {descripcionAlcance && <span>· {descripcionAlcance}</span>}
          </span>
        }
        actions={
          <AdminButtonLink href="/admin/negocio" variant="primary" size="sm" icon={<Briefcase size={18} className="shrink-0" />}>
            Ir a Negocio
          </AdminButtonLink>
        }
      />

      {hayMetricas ? (
        <TableroPortafolio resumen={resumen} alcance={alcanceDelSitio} />
      ) : (
        <AdminCard padding="normal">
          {errorMetricas ? (
            <ErrorState description="No se pudieron cargar las métricas de GitHub. Intenta de nuevo en unos segundos." />
          ) : (
            <EmptyState
              icon={<Activity size={22} />}
              title="Aún sin panel de métricas"
              description="Los commits, rachas y lenguajes de los repositorios se recopilan cada día. Esta vista los mostrará en cuanto el cron de GitHub haga su primera captura."
            />
          )}
        </AdminCard>
      )}

      <AccesosPortafolio modulos={modulos} senales={senalesDeNegocio} />
    </div>
  );
}
