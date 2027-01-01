import React from 'react';
import Link from 'next/link';
import {
  Users,
  DollarSign,
  ChevronRight,
  Ticket,
  ArrowUpRight,
  RefreshCw,
  CalendarDays,
  Target,
  BarChart3,
  BadgeCheck,
  Inbox,
} from 'lucide-react';
import { supabaseServer } from '@/lib/supabaseServer';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  EmptyState,
  ErrorState,
  KpiStrip,
  PageHeader,
  Panel,
  PriorityBadge,
  StatCard,
  StatusBadge,
} from '@/components/admin/ui';
import { getAdminRole } from '@/lib/admin/auth';
import { direccionDeVariacion, formatearVariacion } from '@/lib/metrics/series';
import type { AdminRole } from '@/lib/admin/roles';
import { filtroLeadsVisibles } from '@/lib/admin/leadsVisibles';
import { canAccessAdminPath } from '@/lib/admin/permissions';
import { SerieTemporalChart, type VistaDeSerie } from '@/components/admin/metrics/SerieTemporalChart';
import { diaCubiertoDesde, serieCubierta, serieDiaria, serieMensual, serieSemanal } from '@/lib/metrics/agrupar';

export const dynamic = 'force-dynamic';

const PIPELINE_STAGES = [
  { key: 'new', label: 'Nuevos' },
  { key: 'contacted', label: 'Contactados' },
  { key: 'followed_up', label: 'En seguimiento' },
  { key: 'paid', label: 'Pagados' },
  { key: 'cold', label: 'Fríos' },
  { key: 'lost', label: 'Perdidos' },
] as const;

const DIRECCION_CHIP = { sube: 'up', baja: 'down', igual: 'neutral', sinBase: 'neutral' } as const;

/** Chip de una variación porcentual: texto es-CO con signo tipográfico y dirección según el valor real (0 = neutro). */
function tendenciaDeVariacion(delta: number, label: string) {
  return {
    value: formatearVariacion(delta, 'es-CO'),
    direction: DIRECCION_CHIP[direccionDeVariacion(delta)],
    label,
  };
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    timeZone: 'America/Bogota',
  });
}

function getTimeAgo(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  const diffHrs = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMin < 1) return 'Ahora';
  if (diffMin < 60) return `Hace ${diffMin}m`;
  if (diffHrs < 24) return `Hace ${diffHrs}h`;
  if (diffDays < 7) return `Hace ${diffDays}d`;
  return date.toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    timeZone: 'America/Bogota',
  });
}

function getBogotaDateKey(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: 'America/Bogota',
  }).format(date);
}

const BOGOTA_OFFSET_MS = -5 * 60 * 60 * 1000;

function bogotaStartOfDay(daysAgo = 0): Date {
  const nowBogota = new Date(Date.now() + BOGOTA_OFFSET_MS);
  const date = new Date(nowBogota);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  date.setUTCHours(0, 0, 0, 0);
  return new Date(date.getTime() - BOGOTA_OFFSET_MS);
}

function bogotaStartOfMonth(monthsAgo = 0): Date {
  const nowBogota = new Date(Date.now() + BOGOTA_OFFSET_MS);
  const date = new Date(nowBogota);
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCMonth(date.getUTCMonth() - monthsAgo);
  return new Date(date.getTime() - BOGOTA_OFFSET_MS);
}

function formatMoney(value: number, currency: string): string {
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${currency} ${value.toLocaleString('es-CO')}`;
  }
}

function formatTotals(totals: Record<string, number>): string {
  const entries = Object.entries(totals).filter(([, value]) => value > 0);
  return entries.length > 0
    ? entries.map(([currency, value]) => formatMoney(value, currency)).join(' · ')
    : formatMoney(0, 'USD');
}

function addTotals(
  rows: Array<{ total: number | null; currency: string | null }>
): Record<string, number> {
  return rows.reduce<Record<string, number>>((acc, row) => {
    const currency = row.currency || 'USD';
    acc[currency] = (acc[currency] || 0) + (row.total || 0);
    return acc;
  }, {});
}

/** Lectura de leads del resumen; un `viewer` no recibe los del robot. */
function consultaLeads(role: AdminRole) {
  const consulta = supabaseServer
    .from('leads')
    .select('id, name, email, service_requested, status, created_at, paid_at')
    .order('created_at', { ascending: false });
  const filtro = filtroLeadsVisibles(role);
  return filtro ? consulta.or(filtro) : consulta;
}

/**
 * T-31: antes ~20 viajes a Supabase — un `count` por etapa del pipeline
 * (6) y otro por día de actividad (7), más los 7 de este bloque. Leads y
 * tickets activos de un portafolio personal son pocas filas (cientos, no
 * millones): traer cada tabla UNA vez y agregar en JS es más barato que
 * 20 round-trips de red, y es la opción que la propia ficha ofrece como
 * alternativa a una vista preagregada.
 */
async function getStats(includeRevenue: boolean, role: AdminRole) {
  const firstDayOfMonth = bogotaStartOfMonth(0);
  const firstDayOfPrevMonth = bogotaStartOfMonth(1);
  const firstDayOfMonthIso = firstDayOfMonth.toISOString();
  const firstDayOfPrevMonthIso = firstDayOfPrevMonth.toISOString();

  const [
    { data: leadsRows, error: leadsError },
    { data: ticketsRows, error: ticketsError },
  ] = await Promise.all([
    consultaLeads(role),
    supabaseServer
      .from('tickets')
      .select('id, title, status, priority, created_at')
      .neq('status', 'closed')
      .order('created_at', { ascending: false }),
  ]);

  // Un fallo de lectura no es «cero»: `?? []` lo convertía en 0 leads y
  // 0 tickets, cifras falsas con aspecto de dato. Sin lectura no hay resumen.
  if (leadsError || ticketsError) {
    console.error('Error al leer el resumen de negocio:', leadsError ?? ticketsError);
    return null;
  }

  const leads = leadsRows ?? [];
  const ticketsAbiertos = ticketsRows ?? [];

  const monthLeads = leads.filter((l) => l.created_at >= firstDayOfMonthIso).length;
  const prevLeads = leads.filter((l) => l.created_at >= firstDayOfPrevMonthIso && l.created_at < firstDayOfMonthIso).length;
  const monthPaid = leads.filter((l) => l.status === 'paid' && l.paid_at && l.paid_at >= firstDayOfMonthIso).length;
  // T-32: hacía falta para no inventar un umbral fijo de conversión — ver
  // `conversionDelta` más abajo. Del mismo array ya traído por T-31, sin
  // una consulta nueva.
  const prevPaid = leads.filter(
    (l) => l.status === 'paid' && l.paid_at && l.paid_at >= firstDayOfPrevMonthIso && l.paid_at < firstDayOfMonthIso
  ).length;
  const recentLeads = leads.slice(0, 5);

  const openTickets = ticketsAbiertos.length;
  const urgentTickets = ticketsAbiertos.filter((t) => t.priority === 'high' || t.priority === 'urgent').length;
  const recentTickets = ticketsAbiertos.slice(0, 4);

  let invoiceData: Array<{ total: number | null; currency: string | null }> = [];
  let prevInvoiceData: Array<{ total: number | null; currency: string | null }> = [];

  if (includeRevenue) {
    const { data: invoiceRows, error: invoiceError } = await supabaseServer
      .from('invoices')
      .select('total, currency, created_at')
      .gte('created_at', firstDayOfPrevMonthIso)
      .eq('status', 'paid');

    if (invoiceError) {
      console.error('Error al leer los ingresos del resumen de negocio:', invoiceError);
      return null;
    }

    const rows = invoiceRows ?? [];
    invoiceData = rows.filter((r) => r.created_at >= firstDayOfMonthIso);
    prevInvoiceData = rows.filter((r) => r.created_at < firstDayOfMonthIso);
  }

  const statusCounts = Object.fromEntries(
    PIPELINE_STAGES.map((stage) => [stage.key, leads.filter((l) => l.status === stage.key).length] as const)
  );

  const activityRanges = Array.from({ length: 7 }, (_, index) => {
    const start = bogotaStartOfDay(6 - index);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    return {
      start,
      end,
      key: getBogotaDateKey(start),
      label: start
        .toLocaleDateString('es-CO', {
          weekday: 'short',
          timeZone: 'America/Bogota',
        })
        .replace('.', ''),
    };
  });

  const activityDays = activityRanges.map((range) => {
    const startIso = range.start.toISOString();
    const endIso = range.end.toISOString();
    const count = leads.filter((l) => l.created_at >= startIso && l.created_at < endIso).length;
    return { key: range.key, label: range.label, count };
  });

  // La misma lectura de leads, agrupada por día, semana y mes. Una ventana que
  // la lectura no cubre entera (tope de filas) no se ofrece: saldría a medias.
  const leadsFechados = leads.map((l) => ({ fecha: l.created_at }));
  const cubiertoDesde = diaCubiertoDesde(leadsFechados);
  const todasLasVistas: VistaDeSerie[] = [
    { clave: 'dia', etiqueta: 'Día', granularidad: 'dia', data: serieDiaria(leadsFechados, 30) },
    { clave: 'semana', etiqueta: 'Semana', granularidad: 'semana', data: serieSemanal(leadsFechados, 12) },
    { clave: 'mes', etiqueta: 'Mes', granularidad: 'mes', data: serieMensual(leadsFechados, 12) },
  ];
  const vistasDeLeads = todasLasVistas.filter((vista) => serieCubierta(vista.data, cubiertoDesde));

  const revenueByCurrency = addTotals(invoiceData);
  const prevRevenueByCurrency = addTotals(prevInvoiceData);
  const revenueCurrencies = Object.keys(revenueByCurrency).filter(
    (currency) => revenueByCurrency[currency] > 0
  );
  const singleCurrency =
    revenueCurrencies.length === 1 ? revenueCurrencies[0] : null;
  const revenueIsMixed = revenueCurrencies.length > 1;
  const monthRevenue = singleCurrency ? revenueByCurrency[singleCurrency] : 0;
  const prevRevenue = singleCurrency
    ? prevRevenueByCurrency[singleCurrency] || 0
    : 0;
  const leadsDelta =
    prevLeads && prevLeads > 0
      ? ((monthLeads || 0) - prevLeads) / prevLeads * 100
      : null;
  const revenueDelta =
    singleCurrency && prevRevenue > 0
      ? ((monthRevenue - prevRevenue) / prevRevenue) * 100
      : null;
  const conversionRate =
    monthLeads && monthLeads > 0 ? ((monthPaid || 0) / monthLeads) * 100 : 0;
  const prevConversionRate =
    prevLeads && prevLeads > 0 ? ((prevPaid || 0) / prevLeads) * 100 : null;
  const conversionDelta =
    prevConversionRate !== null && prevConversionRate > 0
      ? ((conversionRate - prevConversionRate) / prevConversionRate) * 100
      : null;

  return {
    monthLeads: monthLeads || 0,
    monthPaid: monthPaid || 0,
    openTickets: openTickets || 0,
    urgentTickets: urgentTickets || 0,
    recentLeads: recentLeads || [],
    recentTickets: recentTickets || [],
    statusCounts,
    activityDays,
    vistasDeLeads,
    revenueByCurrency,
    revenueLabel: formatTotals(revenueByCurrency),
    revenueIsMixed,
    invoiceCount: invoiceData.length,
    averageTicketLabel:
      singleCurrency && invoiceData.length > 0
        ? formatMoney(monthRevenue / invoiceData.length, singleCurrency)
        : null,
    leadsDelta,
    revenueDelta,
    conversionRate,
    conversionDelta,
  };
}

export default async function NegocioDashboardPage() {
  const role = (await getAdminRole()) ?? 'viewer';
  const canSeeRevenue = role === 'owner';
  const canSeeReports = canAccessAdminPath('/admin/reports/time', role);
  const stats = await getStats(canSeeRevenue, role);

  const currentDate = new Date().toLocaleDateString('es-CO', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'America/Bogota',
  });

  const cabecera = (
    <PageHeader
      title="Resumen de negocio"
      description={
        <span className="inline-flex items-center gap-2">
          <CalendarDays size={16} className="shrink-0" aria-hidden="true" />
          {currentDate.charAt(0).toUpperCase() + currentDate.slice(1)}
        </span>
      }
      actions={
        <>
          <form action="/admin/negocio" method="GET">
            <AdminButton type="submit" icon={<RefreshCw size={18} className="shrink-0" />}>
              Actualizar
            </AdminButton>
          </form>
          {canSeeReports && (
            <AdminButtonLink
              href="/admin/reports/time"
              variant="primary"
              icon={<BarChart3 size={18} className="shrink-0" />}
            >
              Reporte de horas
            </AdminButtonLink>
          )}
        </>
      }
    />
  );

  if (!stats) {
    return (
      <div className="space-y-4 lg:space-y-5">
        {cabecera}
        <ErrorState
          title="No se pudo cargar el resumen"
          description="Falló la lectura de leads, tickets o ingresos, y sin ella no hay cifras que mostrar. Intenta de nuevo en unos segundos."
        />
      </div>
    );
  }

  const pipelineTotal = PIPELINE_STAGES.reduce(
    (sum, stage) => sum + (stats.statusCounts[stage.key] || 0),
    0
  );
  const leadsTrend =
    stats.leadsDelta === null
      ? {
          value: 'Sin base',
          direction: 'neutral' as const,
          label: 'Sin leads el mes anterior',
        }
      : tendenciaDeVariacion(stats.leadsDelta, 'vs mes anterior');

  return (
    <div className="space-y-4 lg:space-y-5">
      {cabecera}

      <KpiStrip label="Indicadores principales" columns={4}>
        <StatCard
          title="Leads del mes"
          value={stats.monthLeads.toString()}
          icon={<Users size={16} />}
          trend={leadsTrend}
          description="Nuevos contactos registrados este mes"
          sparkline={stats.activityDays.map((day) => day.count)}
        />
        <StatCard
          title="Tickets abiertos"
          value={stats.openTickets.toString()}
          icon={<Ticket size={16} />}
          trend={
            stats.urgentTickets > 0
              ? {
                  value: `${stats.urgentTickets} urgentes`,
                  direction: 'down',
                  label: 'Requieren atención',
                }
              : {
                  value: 'Sin urgentes',
                  direction: 'neutral',
                  label: 'Bandeja al día',
                }
          }
          description="Tickets de soporte pendientes de cierre"
        />
        <StatCard
          title="Ventas cerradas"
          value={stats.monthPaid.toString()}
          icon={<BadgeCheck size={16} />}
          trend={
            stats.conversionDelta === null
              ? {
                  value: `${stats.conversionRate.toFixed(0)}%`,
                  direction: 'neutral',
                  label: 'Sin base del mes anterior',
                }
              : tendenciaDeVariacion(
                  stats.conversionDelta,
                  `Conversión: ${stats.conversionRate.toFixed(0)}% vs mes anterior`
                )
          }
          description="Leads convertidos en clientes este mes"
        />
        {canSeeRevenue ? (
          <StatCard
            title="Ingresos del mes"
            value={stats.revenueLabel}
            icon={<DollarSign size={16} />}
            trend={
              stats.revenueIsMixed
                ? {
                    value: 'Multimoneda',
                    direction: 'neutral' as const,
                    label: 'Totales separados por moneda',
                  }
                : stats.revenueDelta === null
                  ? {
                      value: 'Sin base',
                      direction: 'neutral' as const,
                      label: 'Sin ingresos el mes anterior',
                    }
                  : tendenciaDeVariacion(stats.revenueDelta, 'vs mes anterior')
            }
            description="Facturación cobrada durante el mes"
          />
        ) : (
          <StatCard
            title="Conversión"
            value={`${stats.conversionRate.toFixed(0)}%`}
            icon={<Target size={16} />}
            trend={{
              value: 'Leads → ventas',
              direction: 'neutral',
              label: 'Conversión del mes',
            }}
            description="Porcentaje de leads que terminaron en venta"
          />
        )}
      </KpiStrip>

      <div className="grid grid-cols-1 gap-4 lg:gap-5 xl:grid-cols-12 xl:items-start">
        <div className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-8">
          {/* Sin ninguna ventana cubierta por la lectura no se dibuja: un «sin leads» sería falso. */}
          {stats.vistasDeLeads.length > 0 && (
            <AdminCard padding="normal">
              <SerieTemporalChart
                nivel={2}
                titulo="Leads recibidos"
                subtitulo="Contactos nuevos por fecha de llegada, hora de Bogotá."
                vistas={stats.vistasDeLeads}
                unidad={['lead', 'leads']}
                forma="area"
                mensajeVacio="Sin leads en este periodo. Los nuevos contactos aparecerán aquí."
              />
            </AdminCard>
          )}

          <Panel
            title="Leads recientes"
            description="Últimos contactos que interactuaron con el sistema"
            padding="none"
            actions={
              <AdminButtonLink href="/admin/leads" icon={<ArrowUpRight size={18} className="shrink-0" />}>
                Ver todos
              </AdminButtonLink>
            }
          >
            {stats.recentLeads.length > 0 ? (
              <ul className="divide-y divide-admin-line">
                {stats.recentLeads.map((lead) => (
                  <li key={lead.id}>
                    <Link
                      href={`/admin/leads/${lead.id}`}
                      aria-label={`Ver lead ${lead.name || 'anónimo'}`}
                      className="grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 transition-colors hover:bg-admin-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_auto_auto] md:px-5"
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-admin-ink">
                          {lead.name || 'Anónimo'}
                        </span>
                        <span className="block truncate text-xs text-text-muted">
                          {lead.email || 'Sin correo'}
                        </span>
                      </span>
                      <span className="justify-self-end md:order-3">
                        <StatusBadge status={lead.status || 'new'} size="sm" />
                      </span>
                      <span className="min-w-0 truncate text-xs text-text-muted md:order-2">
                        {lead.service_requested || 'Consulta general'}
                      </span>
                      <span className="admin-num justify-self-end text-xs text-text-muted md:order-4">
                        {formatDate(new Date(lead.created_at))}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="p-4 md:p-5">
                <EmptyState
                  icon={<Inbox size={24} />}
                  title="Sin leads recientes"
                  description="Los nuevos contactos aparecerán aquí."
                />
              </div>
            )}
          </Panel>
        </div>

        <aside className="min-w-0 space-y-4 lg:space-y-5 xl:col-span-4">
          <Panel
            title="Pipeline"
            description={`Distribución actual de leads · ${pipelineTotal} en total`}
            actions={
              <AdminButtonLink href="/admin/leads" icon={<ChevronRight size={18} className="shrink-0" />}>
                Responder leads
              </AdminButtonLink>
            }
          >
            <ul className="space-y-4">
              {PIPELINE_STAGES.map((stage) => {
                const count = stats.statusCounts[stage.key] || 0;
                const percent =
                  pipelineTotal > 0 ? (count / pipelineTotal) * 100 : 0;

                return (
                  <li key={stage.key}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-text-muted">{stage.label}</span>
                      <span className="admin-num text-xs font-semibold text-admin-ink">{count}</span>
                    </div>
                    <div className="mt-1.5 h-1.5 overflow-hidden rounded-chip bg-admin-raised">
                      <div
                        className="h-full rounded-chip bg-chart-1"
                        style={{ width: `${percent}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>

          <Panel
            title="Tickets activos"
            description={`${stats.openTickets} abiertos · prioriza lo que requiere atención`}
            padding="none"
            actions={
              <AdminButtonLink href="/admin/tickets" icon={<ChevronRight size={18} className="shrink-0" />}>
                Resolver tickets
              </AdminButtonLink>
            }
          >
            {stats.recentTickets.length > 0 ? (
              <ul className="divide-y divide-admin-line">
                {stats.recentTickets.map((ticket) => (
                  <li key={ticket.id}>
                    <Link
                      href={`/admin/tickets/${ticket.id}`}
                      className="block min-h-11 px-4 py-3 transition-colors hover:bg-admin-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 md:px-5"
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0 truncate text-sm font-semibold text-admin-ink">
                          {ticket.title}
                        </span>
                        <PriorityBadge priority={ticket.priority} compact />
                      </span>
                      <span className="mt-2 flex items-center justify-between gap-2">
                        <StatusBadge status={ticket.status} size="sm" />
                        <span className="admin-num text-xs text-text-muted">
                          {getTimeAgo(new Date(ticket.created_at))}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-5 text-sm text-text-muted md:px-5">No hay tickets pendientes.</p>
            )}
          </Panel>

          <Panel title="Resumen del mes">
            <dl className="space-y-3">
              <MetricItem label="Leads" value={stats.monthLeads.toString()} />
              <MetricItem
                label="Conversión"
                value={`${stats.conversionRate.toFixed(0)}%`}
              />
              <MetricItem
                label="Ventas cerradas"
                value={stats.monthPaid.toString()}
              />
              {canSeeRevenue && (
                <>
                  <MetricItem
                    label="Ingresos"
                    value={stats.revenueLabel}
                  />
                  <MetricItem
                    label="Ticket promedio"
                    value={stats.averageTicketLabel ?? '—'}
                  />
                </>
              )}
            </dl>

            <p className="mt-4 border-t border-admin-line pt-3 text-xs leading-relaxed text-text-muted">
              {stats.openTickets > 0
                ? `Tienes ${stats.openTickets} ticket${stats.openTickets === 1 ? '' : 's'} abierto${stats.openTickets === 1 ? '' : 's'}. ${
                    stats.urgentTickets > 0
                      ? `${stats.urgentTickets} con prioridad alta o urgente.`
                      : 'Ninguno es urgente.'
                  }`
                : 'La bandeja de soporte está al día.'}
            </p>
          </Panel>
        </aside>
      </div>
    </div>
  );
}

function MetricItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-admin-line pb-3 last:border-0 last:pb-0">
      <dt className="text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted">{label}</dt>
      <dd className="admin-num min-w-0 break-words text-right text-sm font-semibold text-admin-ink">{value}</dd>
    </div>
  );
}
