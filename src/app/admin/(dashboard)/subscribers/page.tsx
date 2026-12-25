'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  Clock,
  Download,
  Mail,
  RefreshCw,
  Search,
  Send,
  Trash2,
  UserMinus,
  Users,
  XCircle,
} from 'lucide-react';
import { adminFetch } from '@/lib/admin/client-fetch';
import { toCSV } from '@/lib/csv';
import {
  AdminButton,
  ConfirmDialog,
  DataTable,
  EmptyState,
  FilterBar,
  Input,
  KpiStrip,
  PageHeader,
  RowActionItem,
  RowActionsMenu,
  Select,
  StatCard,
  type Column,
} from '@/components/admin/ui';

interface Subscriber {
  id: string;
  email: string;
  source: string;
  consent_at: string;
  followup_sent_at: string | null;
  created_at: string;
  confirmed: boolean;
  confirmation_token: string | null;
  unsubscribed_at: string | null;
}

const SOURCE_LABELS: Record<string, string> = {
  'checklist-pdf': 'Checklist PDF',
  'guia-precios-pdf': 'Guía de Precios',
  'newsletter': 'Newsletter',
  'newsletter_form': 'Newsletter',
  'lead-magnet': 'Lead Magnet',
};

type FiltroEstado = 'all' | 'confirmed' | 'pending' | 'unsubscribed';

const FILTROS: readonly { value: FiltroEstado; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'confirmed', label: 'Confirmados' },
  { value: 'pending', label: 'Pendientes' },
  { value: 'unsubscribed', label: 'Bajas' },
];

/** Estado de suscripción: icono + etiqueta con el color de estado (nunca solo color). */
function EstadoSuscriptor({ s }: { s: Subscriber }) {
  const { Icon, label, clases } = s.unsubscribed_at
    ? { Icon: XCircle, label: 'Baja', clases: 'border-admin-danger/20 bg-admin-danger/10 text-admin-danger' }
    : s.confirmed
      ? { Icon: CheckCircle, label: 'Confirmado', clases: 'border-admin-success/20 bg-admin-success/10 text-admin-success' }
      : { Icon: Clock, label: 'Pendiente', clases: 'border-admin-warning/20 bg-admin-warning/10 text-admin-warning' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-chip border px-2 py-0.5 text-2xs font-semibold ${clases}`}>
      <Icon size={16} aria-hidden="true" className="shrink-0" />
      {label}
    </span>
  );
}

export default function SubscribersPage() {
  const [subscribers, setSubscribers] = useState<Subscriber[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FiltroEstado>('all');
  const [deleting, setDeleting] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [borrando, setBorrando] = useState<Subscriber | null>(null);

  // T-31: la lista que llega del API está acotada (últimos 500) — estos
  // conteos vienen de `count: 'exact', head: true` reales en el servidor,
  // no de filtrar ese array truncado, así el total nunca se queda corto.
  const [counts, setCounts] = useState({ total: 0, confirmed: 0, pending: 0, unsubscribed: 0 });

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const respuesta = await adminFetch<{ data: Subscriber[]; counts: typeof counts }>('/api/admin/subscribers');
      setSubscribers(Array.isArray(respuesta?.data) ? respuesta.data : []);
      if (respuesta?.counts) setCounts(respuesta.counts);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la lista de suscriptores.'
      );
      setSubscribers([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return subscribers.filter(s => {
      const q = search.toLowerCase();
      const matchSearch = !q || s.email.toLowerCase().includes(q) || s.source.toLowerCase().includes(q);
      const matchFilter =
        filter === 'all' ? true :
        filter === 'confirmed' ? s.confirmed && !s.unsubscribed_at :
        filter === 'pending' ? !s.confirmed && !s.unsubscribed_at :
        filter === 'unsubscribed' ? !!s.unsubscribed_at : true;
      return matchSearch && matchFilter;
    });
  }, [subscribers, search, filter]);

  const stats = counts;

  const handleConfirmarBorrado = async () => {
    if (!borrando) return;
    const id = borrando.id;
    const borrado = borrando;
    setDeleting(id);
    setError('');
    try {
      await adminFetch(`/api/admin/subscribers/${id}`, { method: 'DELETE' });
      setSubscribers(prev => prev.filter(s => s.id !== id));
      setBorrando(null);
      setCounts(prev => ({
        total: Math.max(0, prev.total - 1),
        confirmed: borrado.confirmed && !borrado.unsubscribed_at ? Math.max(0, prev.confirmed - 1) : prev.confirmed,
        pending: !borrado.confirmed && !borrado.unsubscribed_at ? Math.max(0, prev.pending - 1) : prev.pending,
        unsubscribed: borrado.unsubscribed_at ? Math.max(0, prev.unsubscribed - 1) : prev.unsubscribed,
      }));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo eliminar el suscriptor.'
      );
    } finally {
      setDeleting(null);
    }
  };

  const handleMarkConfirmed = async (id: string, confirmed: boolean) => {
    setError('');
    try {
      await adminFetch(`/api/admin/subscribers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ confirmed }),
      });
      setSubscribers(prev =>
        prev.map(s => (s.id === id ? { ...s, confirmed } : s))
      );
      setCounts(prev => (
        confirmed
          ? { ...prev, confirmed: prev.confirmed + 1, pending: Math.max(0, prev.pending - 1) }
          : { ...prev, confirmed: Math.max(0, prev.confirmed - 1), pending: prev.pending + 1 }
      ));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo actualizar el suscriptor.'
      );
    }
  };

  const exportCSV = () => {
    const rows = [
      ['Email', 'Fuente', 'Confirmado', 'Fecha Registro', 'Dado de baja'],
      ...filtered.map(s => [
        s.email,
        s.source,
        s.confirmed ? 'Sí' : 'No',
        new Date(s.created_at).toLocaleDateString('es-CO'),
        s.unsubscribed_at ? new Date(s.unsubscribed_at).toLocaleDateString('es-CO') : 'No',
      ]),
    ];
    const csv = toCSV(rows);
    const blob = new Blob([`\uFEFF${csv}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `suscriptores_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const columnas: readonly Column<Subscriber>[] = [
    {
      id: 'email',
      header: 'Email',
      mobile: 'primary',
      cell: (s) => (
        <span className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-field border border-admin-line bg-admin-raised text-text-muted"
          >
            <Mail size={16} />
          </span>
          <span className="min-w-0">
            <span className="block truncate font-semibold text-admin-ink">{s.email}</span>
            {s.unsubscribed_at && (
              <span className="block text-2xs text-admin-danger">
                Baja: <span className="admin-num">{new Date(s.unsubscribed_at).toLocaleDateString('es-CO')}</span>
              </span>
            )}
          </span>
        </span>
      ),
    },
    {
      id: 'fuente',
      header: 'Fuente',
      mobile: 'meta',
      cell: (s) => <span className="text-text-muted">{SOURCE_LABELS[s.source] || s.source}</span>,
    },
    { id: 'estado', header: 'Estado', cell: (s) => <EstadoSuscriptor s={s} /> },
    {
      id: 'registro',
      header: 'Registro',
      cell: (s) => (
        <span className="admin-num text-xs text-text-muted">
          {new Date(s.created_at).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' })}
          {' · '}
          {new Date(s.created_at).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
        </span>
      ),
    },
    {
      id: 'seguimiento',
      header: 'Seguimiento',
      cell: (s) =>
        s.followup_sent_at ? (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-admin-ink">
            <Send size={16} aria-hidden="true" className="shrink-0" />
            Enviado
          </span>
        ) : (
          <span className="text-text-muted">Sin enviar</span>
        ),
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Suscriptores"
        description="Quién se suscribió a cada lead magnet y si ya confirmó su correo."
        actions={
          <>
            <AdminButton onClick={exportCSV} icon={<Download size={18} className="shrink-0" />}>
              Exportar CSV
            </AdminButton>
            <AdminButton
              onClick={load}
              disabled={loading}
              icon={<RefreshCw size={18} className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />}
            >
              Actualizar
            </AdminButton>
          </>
        }
      />

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-field border border-admin-danger/30 bg-admin-danger/10 p-3.5 text-xs font-medium text-admin-danger"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <KpiStrip label="Resumen de suscriptores" columns={4}>
        <StatCard
          title="Total"
          value={stats.total.toString()}
          icon={<Users />}
          color="primary"
          description="Registros en la lista"
        />
        <StatCard
          title="Confirmados"
          value={stats.confirmed.toString()}
          icon={<CheckCircle />}
          color="success"
          description="Con consentimiento activo"
        />
        <StatCard
          title="Pendientes"
          value={stats.pending.toString()}
          icon={<Clock />}
          color="warning"
          description="Sin confirmar todavía"
        />
        <StatCard
          title="Bajas"
          value={stats.unsubscribed.toString()}
          icon={<UserMinus />}
          color="danger"
          description="Suscriptores dados de baja"
        />
      </KpiStrip>

      <FilterBar label="Filtrar suscriptores" onSubmit={(e) => e.preventDefault()}>
        <Input
          label="Buscar por email o fuente"
          hideLabel
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar por email o fuente..."
          startAdornment={<Search size={16} />}
          containerClassName="sm:min-w-64 sm:flex-1"
        />
        <Select
          label="Filtrar por estado"
          hideLabel
          value={filter}
          onChange={(e) => setFilter(e.target.value as FiltroEstado)}
          options={FILTROS}
          containerClassName="sm:w-52"
        />
      </FilterBar>

      <DataTable
        caption="Suscriptores"
        columns={columnas}
        rows={filtered}
        rowKey={(s) => s.id}
        loading={loading}
        empty={
          <EmptyState
            icon={<Mail size={20} aria-hidden="true" />}
            title="Sin resultados"
            description={search || filter !== 'all' ? 'Prueba con otros filtros.' : 'Aún no hay suscriptores registrados.'}
          />
        }
        actions={(s) => (
          <>
            {!s.confirmed && !s.unsubscribed_at && (
              <AdminButton
                size="sm"
                onClick={() => handleMarkConfirmed(s.id, true)}
                title="Marcar como confirmado"
                aria-label={`Confirmar ${s.email}`}
                icon={<CheckCircle size={18} className="shrink-0" />}
              >
                Confirmar
              </AdminButton>
            )}
            <RowActionsMenu label={s.email}>
              {s.confirmed && (
                <RowActionItem icon={<XCircle size={16} />} onClick={() => handleMarkConfirmed(s.id, false)}>
                  Marcar pendiente
                </RowActionItem>
              )}
              <RowActionItem icon={<Trash2 size={16} />} tone="danger" onClick={() => setBorrando(s)}>
                Eliminar suscriptor
              </RowActionItem>
            </RowActionsMenu>
          </>
        )}
        footer={
          <p className="border-t border-admin-line px-3.5 py-3 text-xs text-text-muted">
            <span className="admin-num">
              {filtered.length} de {subscribers.length}
            </span>{' '}
            suscriptores mostrados
            {filter !== 'all' && <> · Filtro activo: {FILTROS.find((f) => f.value === filter)?.label}</>}
          </p>
        }
      />

      <ConfirmDialog
        open={Boolean(borrando)}
        onClose={() => setBorrando(null)}
        onConfirm={handleConfirmarBorrado}
        title="Eliminar suscriptor"
        description={borrando ? `«${borrando.email}» se eliminará definitivamente.` : ''}
        confirmLabel="Eliminar"
        tone="danger"
        busy={borrando ? deleting === borrando.id : false}
      />
    </div>
  );
}
