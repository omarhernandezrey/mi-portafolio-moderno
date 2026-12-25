'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, Search, RefreshCw, X, AlertTriangle,
  CheckCircle, Clock, Zap, ChevronDown, ChevronUp,
  AlertCircle,
} from 'lucide-react';
import {
  AdminButton,
  DataTable,
  EmptyState,
  FilterBar,
  Input,
  KpiStrip,
  PageHeader,
  Panel,
  Segmented,
  Select,
  StatCard,
  type Column,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';
import { assignSeriesColors } from '@/lib/charts/palette';

interface ApiLog {
  id: string;
  created_at: string;
  provider: string;
  latency_ms: number | null;
  status: string | null;
  error_message: string | null;
  http_status: number | null;
  session_id: string | null;
}

/**
 * T-30: la paleta por proveedor era 8 colores crudos de Tailwind elegidos a
 * mano (`orange-500`, `purple-500`...), fuera del sistema de 10 paletas.
 * `assignSeriesColors` reparte los mismos 8 proveedores conocidos en los
 * slots fijos de `--chart-*` — el color sigue al proveedor, no a su posición.
 */
const PROVEEDORES_CONOCIDOS = [
  'groq', 'openrouter', 'cerebras', 'nvidia', 'mistral', 'deepseek', 'openai', 'anthropic',
] as const;
const COLOR_POR_PROVEEDOR = assignSeriesColors(PROVEEDORES_CONOCIDOS, (p) => p);

function provColor(provider: string | undefined): { className: string; style?: React.CSSProperties } {
  const clave = (provider ?? '').toLowerCase();
  const asignado = COLOR_POR_PROVEEDOR.find((c) => c.key === clave);
  if (!asignado) {
    return { className: 'bg-admin-raised text-text-muted border-admin-line' };
  }
  const { color } = asignado;
  return {
    className: '',
    style: {
      color,
      borderColor: `color-mix(in oklab, ${color} 35%, transparent)`,
      backgroundColor: `color-mix(in oklab, ${color} 12%, transparent)`,
    },
  };
}

function formatLatency(ms: number | null): string {
  if (!ms) return '—';
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
  return `${ms}ms`;
}

function isError(log: ApiLog): boolean {
  return !!(log.error_message || (log.http_status && log.http_status >= 400) || log.status === 'error');
}

const FILTROS_ESTADO = [
  { value: 'all', label: 'Todo' },
  { value: 'ok', label: 'OK' },
  { value: 'error', label: 'Errores' },
] as const;

export default function ApiLogsPage() {
  const [logs, setLogs] = useState<ApiLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [providerFilter, setProviderFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'ok' | 'error'>('all');
  const [expanded, setExpanded] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 50;

  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const data = await adminFetch<ApiLog[]>('/api/admin/logs?limit=500');
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar los logs.'
      );
      setLogs([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const providers = useMemo(() => [...new Set(logs.map(l => l.provider))].sort(), [logs]);

  const filtered = useMemo(() => {
    return logs.filter(l => {
      const q = search.toLowerCase();
      const matchSearch = !q ||
        l.provider.toLowerCase().includes(q) ||
        l.session_id?.toLowerCase().includes(q) ||
        l.error_message?.toLowerCase().includes(q);
      const matchProvider = !providerFilter || l.provider === providerFilter;
      const matchStatus =
        statusFilter === 'all' ? true :
        statusFilter === 'error' ? isError(l) :
        !isError(l);
      return matchSearch && matchProvider && matchStatus;
    });
  }, [logs, search, providerFilter, statusFilter]);

  const stats = useMemo(() => {
    const total = logs.length;
    const errors = logs.filter(isError).length;
    const latencies = logs.filter(l => l.latency_ms).map(l => l.latency_ms!);
    const avgLatency = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
    const errorRate = total ? ((errors / total) * 100).toFixed(1) : '0';

    const byProvider: Record<string, { total: number; errors: number; avgLatency: number }> = {};
    logs.forEach(l => {
      if (!byProvider[l.provider]) byProvider[l.provider] = { total: 0, errors: 0, avgLatency: 0 };
      byProvider[l.provider].total++;
      if (isError(l)) byProvider[l.provider].errors++;
    });
    Object.entries(byProvider).forEach(([p]) => {
      const pLogs = logs.filter(l => l.provider === p && l.latency_ms);
      byProvider[p].avgLatency = pLogs.length
        ? Math.round(pLogs.reduce((a, l) => a + l.latency_ms!, 0) / pLogs.length)
        : 0;
    });

    return { total, errors, avgLatency, errorRate, byProvider };
  }, [logs]);

  const paginated = filtered.slice(0, page * PAGE_SIZE);
  const hasMore = paginated.length < filtered.length;
  const hayFiltros = Boolean(search || providerFilter || statusFilter !== 'all');

  const columns: readonly Column<ApiLog>[] = [
    {
      id: 'estado',
      header: 'Estado',
      mobile: 'primary',
      cell: (log) =>
        isError(log) ? (
          <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.06em] text-admin-danger">
            <AlertTriangle size={16} className="shrink-0" aria-hidden="true" />
            Error
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.06em] text-admin-success">
            <CheckCircle size={16} className="shrink-0" aria-hidden="true" />
            OK
          </span>
        ),
    },
    {
      id: 'proveedor',
      header: 'Proveedor',
      mobile: 'meta',
      cell: (log) => {
        const { className, style } = provColor(log.provider);
        return (
          <span
            className={`rounded-chip border px-2 py-0.5 text-2xs font-semibold uppercase ${className}`}
            style={style}
          >
            {log.provider}
          </span>
        );
      },
    },
    {
      id: 'http',
      header: 'HTTP',
      align: 'right',
      cell: (log) =>
        log.http_status ? (
          <span className="admin-num">{log.http_status}</span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: 'latencia',
      header: 'Latencia',
      align: 'right',
      cell: (log) => <span className="admin-num">{formatLatency(log.latency_ms)}</span>,
    },
    {
      id: 'timestamp',
      header: 'Timestamp',
      align: 'right',
      cell: (log) => (
        <span className="admin-num whitespace-nowrap text-xs text-text-muted">
          {new Date(log.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short' })}{' '}
          {new Date(log.created_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
        </span>
      ),
    },
    {
      id: 'session',
      header: 'Session',
      cell: (log) =>
        log.session_id ? (
          <span className="admin-num text-xs text-text-muted">{log.session_id.slice(0, 8)}…</span>
        ) : (
          <span className="text-text-muted">—</span>
        ),
    },
    {
      id: 'detalle',
      header: 'Detalle',
      width: 'w-[28%]',
      cell: (log) => {
        if (!log.error_message) return <span className="text-text-muted">—</span>;
        const isOpen = expanded === log.id;
        return (
          <div className="flex min-w-0 flex-col items-start gap-1">
            <p
              className={`min-w-0 break-all font-mono text-xs leading-relaxed text-admin-danger ${
                isOpen ? '' : 'line-clamp-2'
              }`}
            >
              {log.error_message}
            </p>
            <AdminButton
              size="sm"
              variant="ghost"
              aria-expanded={isOpen}
              onClick={() => setExpanded(isOpen ? null : log.id)}
              icon={
                isOpen ? (
                  <ChevronUp size={18} className="shrink-0" />
                ) : (
                  <ChevronDown size={18} className="shrink-0" />
                )
              }
            >
              {isOpen ? 'Ocultar error' : 'Ver error completo'}
            </AdminButton>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Logs de API"
        description="Llamadas a proveedores de IA y su latencia."
        actions={
          <AdminButton
            onClick={load}
            disabled={loading}
            icon={
              <RefreshCw size={18} className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />
            }
          >
            Actualizar
          </AdminButton>
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-field border border-admin-danger/30 bg-admin-danger/10 p-3.5 text-xs font-medium text-admin-danger"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      <KpiStrip label="Resumen de logs" columns={4}>
        <StatCard
          title="Total llamadas"
          value={stats.total.toString()}
          icon={<Activity size={16} />}
          description="Últimas 500 llamadas"
        />
        <StatCard
          title="Tasa de error"
          value={`${stats.errorRate}%`}
          icon={<AlertTriangle size={16} />}
          color={stats.errors > 0 ? 'danger' : 'primary'}
          description={`${stats.errors} errores`}
        />
        <StatCard
          title="Latencia media"
          value={formatLatency(stats.avgLatency)}
          icon={<Clock size={16} />}
          description="Promedio de esas llamadas"
        />
        <StatCard
          title="Proveedores"
          value={providers.length.toString()}
          icon={<Zap size={16} />}
          description="Con llamadas en esa ventana"
        />
      </KpiStrip>

      {Object.keys(stats.byProvider).length > 0 && (
        <Panel
          title="Uso por proveedor"
          description="Sobre las últimas 500 llamadas. Pulsa uno para filtrar la lista."
        >
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {Object.entries(stats.byProvider).sort((a, b) => b[1].total - a[1].total).map(([provider, data]) => {
              const { className: colorClass, style } = provColor(provider);
              const errorRate = ((data.errors / data.total) * 100).toFixed(0);
              return (
                <button
                  key={provider}
                  type="button"
                  aria-pressed={providerFilter === provider}
                  className={`min-h-11 min-w-0 rounded-field border px-3.5 py-3 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 aria-pressed:ring-2 aria-pressed:ring-primary/40 ${colorClass}`}
                  style={style}
                  onClick={() => { setProviderFilter(providerFilter === provider ? '' : provider); setPage(1); }}
                >
                  <div className="truncate text-2xs font-semibold uppercase tracking-[0.06em]">{provider}</div>
                  <div className="admin-num mt-1 text-lg font-semibold">{data.total}</div>
                  <div className="text-2xs font-medium text-text-muted">
                    <span className="admin-num">{errorRate}%</span> err · <span className="admin-num">{formatLatency(data.avgLatency)}</span> avg
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>
      )}

      <FilterBar label="Filtrar logs" onSubmit={(e) => e.preventDefault()}>
        <Input
          label="Buscar"
          hideLabel
          type="search"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          placeholder="Buscar por proveedor, session ID o error..."
          startAdornment={<Search size={16} />}
          containerClassName="sm:min-w-64 sm:flex-1"
        />
        <Select
          label="Proveedor"
          hideLabel
          value={providerFilter}
          onChange={(e) => { setProviderFilter(e.target.value); setPage(1); }}
          options={[
            { value: '', label: 'Todos los proveedores' },
            ...providers.map((p) => ({ value: p, label: p })),
          ]}
          containerClassName="sm:w-56"
        />
        <Segmented
          ariaLabel="Estado de la llamada"
          options={FILTROS_ESTADO}
          value={statusFilter}
          onChange={(value) => { setStatusFilter(value); setPage(1); }}
        />
        {hayFiltros && (
          <AdminButton
            type="button"
            variant="ghost"
            icon={<X size={18} className="shrink-0" />}
            onClick={() => { setSearch(''); setProviderFilter(''); setStatusFilter('all'); setPage(1); }}
          >
            Limpiar filtros
          </AdminButton>
        )}
      </FilterBar>

      <p className="text-xs text-text-muted" aria-live="polite">
        <span className="admin-num font-semibold text-admin-ink">{filtered.length}</span> logs mostrados
        {' '}de las últimas 500 llamadas
      </p>

      <DataTable
        caption="Logs de llamadas a proveedores de IA"
        columns={columns}
        rows={paginated}
        rowKey={(log) => log.id}
        loading={loading}
        empty={
          <EmptyState
            icon={<Activity size={24} />}
            title="Sin logs"
            description={
              hayFiltros
                ? 'Prueba con otros filtros.'
                : 'No hay logs de API registrados todavía.'
            }
          />
        }
        footer={
          hasMore ? (
            <div className="flex justify-center p-3">
              <AdminButton onClick={() => setPage(p => p + 1)}>
                Mostrar {Math.min(PAGE_SIZE, filtered.length - paginated.length)} más
              </AdminButton>
            </div>
          ) : undefined
        }
      />
    </div>
  );
}
