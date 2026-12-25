'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Trash2,
  CheckCircle,
  XCircle,
  Activity,
  Shield,
  Link as LinkIcon,
  Zap,
  RefreshCw,
  ToggleLeft,
  ToggleRight,
  AlertTriangle,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  ConfirmDialog,
  EmptyState,
  KpiStrip,
  PageHeader,
  Panel,
  SkeletonRegion,
  SkeletonText,
  StatCard,
  adminButtonClasses,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

interface Webhook {
  id: string;
  url: string;
  events: string[];
  secret: string;
  active: boolean;
  created_at: string;
  updated_at: string;
}

interface WebhookLog {
  id: string;
  webhook_id: string;
  event_type: string;
  payload: Record<string, unknown>;
  response_status: number | null;
  response_body: string | null;
  error: string | null;
  attempt: number;
  created_at: string;
  webhook?: { url: string } | null;
}

export default function AdminWebhooksPage() {
  const [webhooks, setWebhooks] = useState<Webhook[]>([]);
  const [logs, setLogs] = useState<WebhookLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [testing, setTesting] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [toggling, setToggling] = useState<string | null>(null);
  const [borrando, setBorrando] = useState<Webhook | null>(null);
  const [error, setError] = useState('');
  const [testResults, setTestResults] = useState<
    Record<
      string,
      { success: boolean; status?: number | null; error?: string | null }
    >
  >({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const [webhooksData, logsData] = await Promise.all([
        adminFetch<Webhook[]>('/api/admin/webhooks'),
        adminFetch<WebhookLog[]>('/api/admin/webhook-logs'),
      ]);
      setWebhooks(Array.isArray(webhooksData) ? webhooksData : []);
      setLogs(Array.isArray(logsData) ? logsData : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los webhooks.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function hostDe(url: string): string {
    try {
      return new URL(url).host;
    } catch {
      return url;
    }
  }

  const handleConfirmarBorrado = async () => {
    if (!borrando) return;
    const { id } = borrando;
    setDeleting(id);
    setError('');

    try {
      await adminFetch(`/api/admin/webhooks/${id}`, { method: 'DELETE' });
      setWebhooks((prev) => prev.filter((webhook) => webhook.id !== id));
      setBorrando(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo eliminar el webhook.'
      );
    } finally {
      setDeleting(null);
    }
  };

  const handleToggle = async (webhook: Webhook) => {
    setToggling(webhook.id);
    setError('');

    try {
      await adminFetch(`/api/admin/webhooks/${webhook.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !webhook.active }),
      });
      setWebhooks((prev) =>
        prev.map((item) =>
          item.id === webhook.id ? { ...item, active: !item.active } : item
        )
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo actualizar el webhook.'
      );
    } finally {
      setToggling(null);
    }
  };

  const handleTest = async (id: string) => {
    setTesting(id);
    setError('');

    try {
      const data = await adminFetch<{
        success: boolean;
        status?: number | null;
        error?: string | null;
      }>(`/api/admin/webhooks/${id}/test`, { method: 'POST' });
      setTestResults((prev) => ({ ...prev, [id]: data }));
      const logsData = await adminFetch<WebhookLog[]>(
        '/api/admin/webhook-logs'
      );
      setLogs(Array.isArray(logsData) ? logsData : []);
    } catch (err) {
      setTestResults((prev) => ({
        ...prev,
        [id]: {
          success: false,
          error: err instanceof Error ? err.message : 'Error al probar',
        },
      }));
    } finally {
      setTesting(null);
    }
  };

  const getTimeAgo = (date: string) => {
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Ahora';
    if (mins < 60) return `Hace ${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `Hace ${hrs}h`;
    return `Hace ${Math.floor(hrs / 24)}d`;
  };

  const activeCount = webhooks.filter((webhook) => webhook.active).length;
  const errorLogs = logs.filter(
    (log) =>
      Boolean(log.error) ||
      (log.response_status !== null && log.response_status >= 400)
  ).length;

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Webhooks"
        description="Envía eventos del CRM a herramientas externas."
        actions={
          <>
            <AdminButton
              onClick={load}
              disabled={loading}
              icon={
                <RefreshCw size={18} className={`shrink-0 ${loading ? 'animate-spin' : ''}`} />
              }
            >
              Actualizar
            </AdminButton>
            <AdminButtonLink
              href="/admin/webhooks/new"
              variant="primary"
              icon={<Plus size={18} className="shrink-0" />}
            >
              Nuevo webhook
            </AdminButtonLink>
          </>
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

      <KpiStrip label="Resumen de webhooks" columns={4}>
        <StatCard
          title="Endpoints"
          value={webhooks.length.toString()}
          icon={<LinkIcon size={16} />}
          description="Webhooks registrados"
        />
        <StatCard
          title="Activos"
          value={activeCount.toString()}
          icon={<CheckCircle size={16} />}
          description="Recibiendo eventos"
        />
        <StatCard
          title="Envíos"
          value={logs.length.toString()}
          icon={<Activity size={16} />}
          description="Intentos recientes"
        />
        <StatCard
          title="Errores"
          value={errorLogs.toString()}
          icon={<AlertTriangle size={16} />}
          color={errorLogs > 0 ? 'danger' : 'primary'}
          description="Fallos en los envíos"
        />
      </KpiStrip>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-5">
        <Panel
          title="Endpoints registrados"
          description={`${activeCount}/${webhooks.length} activos`}
          padding="none"
        >
          {loading ? (
            <SkeletonRegion
              loading
              label="webhooks"
              className="p-4 md:p-5"
              skeleton={<SkeletonText lines={3} />}
            >
              {null}
            </SkeletonRegion>
          ) : webhooks.length === 0 ? (
            <div className="p-4 md:p-5">
              <EmptyState
                icon={<Zap size={24} />}
                title="Sin webhooks"
                description="Conecta el CRM con tus herramientas favoritas."
                action={
                  <AdminButtonLink
                    href="/admin/webhooks/new"
                    variant="primary"
                    icon={<Plus size={18} className="shrink-0" />}
                  >
                    Crear el primero
                  </AdminButtonLink>
                }
              />
            </div>
          ) : (
            <ul className="divide-y divide-admin-line">
              {webhooks.map((webhook) => {
                const testResult = testResults[webhook.id];

                return (
                  <li key={webhook.id} className="space-y-3 px-4 py-4 md:px-5">
                    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
                      <div className="min-w-0 flex-1 basis-56">
                        <p className="break-all text-sm font-semibold text-admin-ink">
                          {webhook.url}
                        </p>
                        <p className="admin-num mt-0.5 text-xs text-text-muted">
                          ID: {webhook.id.split('-')[0]}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
                          {webhook.active ? (
                            <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.06em] text-admin-success">
                              <CheckCircle size={16} className="shrink-0" aria-hidden="true" />
                              Activo
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-2xs font-semibold uppercase tracking-[0.06em] text-admin-danger">
                              <XCircle size={16} className="shrink-0" aria-hidden="true" />
                              Inactivo
                            </span>
                          )}
                          <span className="admin-num text-xs text-text-muted">
                            {getTimeAgo(webhook.created_at)}
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <AdminButton
                          onClick={() => handleTest(webhook.id)}
                          disabled={testing === webhook.id || !webhook.active}
                          icon={
                            testing === webhook.id ? (
                              <Loader2 size={18} className="shrink-0 animate-spin" />
                            ) : (
                              <Zap size={18} className="shrink-0" />
                            )
                          }
                        >
                          Ping
                        </AdminButton>
                        <AdminButton
                          onClick={() => handleToggle(webhook)}
                          disabled={toggling === webhook.id}
                          aria-label={
                            webhook.active
                              ? 'Desactivar webhook'
                              : 'Activar webhook'
                          }
                          icon={
                            toggling === webhook.id ? (
                              <Loader2 size={18} className="shrink-0 animate-spin" />
                            ) : webhook.active ? (
                              <ToggleRight size={18} className="shrink-0" />
                            ) : (
                              <ToggleLeft size={18} className="shrink-0" />
                            )
                          }
                        >
                          {webhook.active ? 'Desactivar' : 'Activar'}
                        </AdminButton>
                        <button
                          type="button"
                          onClick={() => setBorrando(webhook)}
                          disabled={deleting === webhook.id}
                          title="Eliminar webhook"
                          aria-label="Eliminar webhook"
                          className={adminButtonClasses({ variant: 'danger', className: 'w-11' })}
                        >
                          {deleting === webhook.id ? (
                            <Loader2 size={20} className="shrink-0 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 size={20} className="shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <ul className="flex flex-wrap gap-1.5" aria-label="Eventos suscritos">
                      {webhook.events.map((event) => (
                        <li
                          key={event}
                          className="admin-num rounded-chip border border-admin-line bg-admin-raised px-2 py-0.5 text-2xs text-admin-ink"
                        >
                          {event}
                        </li>
                      ))}
                    </ul>

                    <p className="flex items-center gap-2 text-xs text-text-muted">
                      <Shield size={16} className="shrink-0" aria-hidden="true" />
                      HMAC-SHA256 configurado
                    </p>

                    {testResult && (
                      <p
                        role="status"
                        className={`flex items-start gap-2 border-t border-admin-line pt-3 text-xs font-medium ${
                          testResult.success ? 'text-admin-success' : 'text-admin-danger'
                        }`}
                      >
                        {testResult.success ? (
                          <>
                            <CheckCircle size={16} className="mt-px shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">
                              Ping exitoso — HTTP {testResult.status}
                            </span>
                          </>
                        ) : (
                          <>
                            <AlertTriangle size={16} className="mt-px shrink-0" aria-hidden="true" />
                            <span className="min-w-0 break-words">
                              {testResult.error || `Error HTTP ${testResult.status}`}
                            </span>
                          </>
                        )}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>

        <Panel title="Últimos envíos" padding="none">
          {logs.length === 0 ? (
            <div className="p-4 md:p-5">
              <EmptyState
                icon={<Activity size={20} />}
                title="Sin actividad"
                description="No hay envíos recientes."
              />
            </div>
          ) : (
            <ul className="divide-y divide-admin-line">
              {logs.map((log) => {
                const exito = Boolean(log.response_status && log.response_status < 300);
                const fallo = !exito && Boolean(log.error || (log.response_status && log.response_status >= 400));
                return (
                  <li key={log.id} className="px-4 py-3 md:px-5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="admin-num min-w-0 break-all text-xs text-admin-ink">
                        {log.event_type}
                      </span>
                      <span
                        className={`admin-num shrink-0 rounded-chip border border-admin-line px-1.5 py-0.5 text-2xs font-semibold ${
                          exito
                            ? 'text-admin-success'
                            : fallo
                              ? 'text-admin-danger'
                              : 'text-text-muted'
                        }`}
                      >
                        {log.response_status || 'ERR'}
                      </span>
                    </div>
                    {log.error && (
                      <p className="mt-1 break-words text-xs text-admin-danger">
                        {log.error}
                      </p>
                    )}
                    <p className="admin-num mt-1 text-xs text-text-muted">
                      {getTimeAgo(log.created_at)}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      </div>

      <ConfirmDialog
        open={Boolean(borrando)}
        onClose={() => setBorrando(null)}
        onConfirm={handleConfirmarBorrado}
        title="Eliminar webhook"
        description={borrando ? `¿Eliminar webhook para ${hostDe(borrando.url)}?` : ''}
        confirmLabel="Eliminar"
        tone="danger"
        busy={borrando ? deleting === borrando.id : false}
      />
    </div>
  );
}
