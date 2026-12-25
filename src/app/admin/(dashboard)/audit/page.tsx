'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollText, Search, RefreshCw, AlertCircle } from 'lucide-react';
import {
  AdminButton,
  DataTable,
  EmptyState,
  FilterBar,
  Input,
  PageHeader,
  Select,
  type Column,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

interface AuditLog {
  id: string;
  actor_email: string;
  actor_role: string;
  action: string;
  resource_type: string;
  resource_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  'lead.create': 'Lead creado',
  'lead.status_update': 'Estado de lead',
  'lead.industry_update': 'Industria de lead',
  'ticket.create': 'Ticket creado',
  'ticket.update': 'Ticket actualizado',
  'ticket.message': 'Mensaje en ticket',
  'invoice.generate': 'Factura generada',
  'timer.start': 'Timer iniciado',
  'timer.stop': 'Timer detenido',
  'subscriber.update': 'Suscriptor actualizado',
  'subscriber.delete': 'Suscriptor eliminado',
  'webhook.create': 'Webhook creado',
  'webhook.update': 'Webhook actualizado',
  'webhook.delete': 'Webhook eliminado',
  'webhook.test': 'Webhook testeado',
};

/** Tamaño de la ventana que lee la página: son las últimas N entradas, no el total. */
const VENTANA_ENTRADAS = 200;

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}

const COLUMNAS: readonly Column<AuditLog>[] = [
  {
    id: 'actor',
    header: 'Actor',
    mobile: 'primary',
    cell: (log) => (
      <span className="block min-w-0">
        <span className="block truncate font-semibold text-admin-ink" title={log.actor_email}>
          {log.actor_email}
        </span>
        <span className="block text-2xs text-text-muted">{log.actor_role}</span>
      </span>
    ),
  },
  {
    id: 'accion',
    header: 'Acción',
    mobile: 'meta',
    cell: (log) => (
      <span className="font-semibold text-admin-ink">{ACTION_LABELS[log.action] || log.action}</span>
    ),
  },
  {
    id: 'cuando',
    header: 'Cuándo',
    mobile: 'meta',
    cell: (log) => <span className="admin-num text-xs text-text-muted">{formatWhen(log.created_at)}</span>,
  },
  {
    id: 'recurso',
    header: 'Recurso',
    cell: (log) => (
      <span className="admin-num break-all text-xs text-text-muted">
        {log.resource_type}
        {log.resource_id ? ` · ${log.resource_id.slice(0, 8)}…` : ''}
      </span>
    ),
  },
  {
    id: 'detalle',
    header: 'Detalle',
    cell: (log) =>
      log.metadata && Object.keys(log.metadata).length > 0 ? (
        <pre className="admin-num max-w-full whitespace-pre-wrap break-all rounded-field border border-admin-line bg-admin-bg p-2 text-2xs text-text-muted lg:max-w-xs">
          {JSON.stringify(log.metadata, null, 0)}
        </pre>
      ) : (
        <span className="text-xs text-text-muted">Sin detalle</span>
      ),
  },
];

/** Espera tras la última tecla antes de consultar — ver T-28: hoy es una
 * petición por tecla, con respuestas fuera de orden que pueden pintar un
 * resultado viejo encima de uno más nuevo. */
const DEBOUNCE_BUSQUEDA_MS = 300;

export default function AdminAuditPage() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [busquedaDebounced, setBusquedaDebounced] = useState('');
  const [actionFilter, setActionFilter] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const temporizador = setTimeout(() => setBusquedaDebounced(search), DEBOUNCE_BUSQUEDA_MS);
    return () => clearTimeout(temporizador);
  }, [search]);

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ limit: String(VENTANA_ENTRADAS) });
    if (actionFilter) params.set('action', actionFilter);
    if (busquedaDebounced.trim()) params.set('actor', busquedaDebounced.trim());

    try {
      const data = await adminFetch<AuditLog[]>(`/api/admin/audit?${params}`, { signal });
      setLogs(Array.isArray(data) ? data : []);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el registro de auditoría.'
      );
      setLogs([]);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [actionFilter, busquedaDebounced]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const actions = useMemo(() => {
    const set = new Set(logs.map((l) => l.action));
    return Array.from(set).sort();
  }, [logs]);

  const opcionesAccion = useMemo(
    () => [
      { value: '', label: 'Todas las acciones' },
      ...Object.entries(ACTION_LABELS).map(([value, label]) => ({ value, label })),
      ...actions.filter((a) => !ACTION_LABELS[a]).map((a) => ({ value: a, label: a })),
    ],
    [actions],
  );

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Auditoría"
        description={
          <>
            Registro de acciones administrativas (quién, qué, cuándo). Muestra las últimas{' '}
            <span className="admin-num">{VENTANA_ENTRADAS}</span> entradas, no el historial completo.
          </>
        }
        actions={
          <AdminButton
            onClick={() => load()}
            disabled={loading}
            icon={
              <RefreshCw size={18} aria-hidden="true" className={loading ? 'shrink-0 animate-spin' : 'shrink-0'} />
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
          <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <FilterBar label="Filtrar auditoría" onSubmit={(e) => e.preventDefault()}>
        <Input
          label="Actor"
          hideLabel
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filtrar por email del actor..."
          startAdornment={<Search size={18} className="shrink-0" aria-hidden="true" />}
          containerClassName="sm:min-w-64 sm:flex-1"
        />
        <Select
          label="Filtrar por acción"
          hideLabel
          value={actionFilter}
          onChange={(e) => setActionFilter(e.target.value)}
          options={opcionesAccion}
          containerClassName="sm:w-56"
        />
      </FilterBar>

      {/* Un fallo de lectura se avisa arriba; no se pinta además como «Sin eventos». */}
      {!error && (
        <DataTable
          caption="Registro de auditoría"
          columns={COLUMNAS}
          rows={logs}
          rowKey={(log) => log.id}
          loading={loading}
          empty={
            <EmptyState
              icon={<ScrollText size={20} aria-hidden="true" />}
              title="Sin eventos"
              description="Aún no hay acciones registradas. Aplica la migración admin_audit_logs si es la primera vez."
            />
          }
        />
      )}
    </div>
  );
}
