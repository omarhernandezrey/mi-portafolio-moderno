"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  Play,
  Square,
  Clock,
  RefreshCw,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import {
  AdminButton,
  EmptyState,
  Input,
  PageHeader,
  Panel,
  Select,
  SkeletonRegion,
  SkeletonText,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

interface TimerEntry {
  id: string;
  description: string;
  started_at: string;
  leads?: { name: string; company?: string };
}

interface LeadSummary {
  id: string;
  name: string;
  company?: string;
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}

/** Tiempo transcurrido desde `desde`, calculado del reloj del navegador y de la hora real de inicio. */
function formatoTranscurrido(desde: string, ahora: number): string {
  const inicio = new Date(desde).getTime();
  if (Number.isNaN(inicio)) return '--:--:--';
  const total = Math.max(0, Math.floor((ahora - inicio) / 1000));
  const horas = Math.floor(total / 3600);
  const minutos = Math.floor((total % 3600) / 60);
  return `${dosDigitos(horas)}:${dosDigitos(minutos)}:${dosDigitos(total % 60)}`;
}

function Contador({ desde }: { desde: string }) {
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setAhora(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <p className="admin-num text-4xl font-semibold leading-none tabular-nums text-admin-ink sm:text-5xl">
      {/* Un párrafo no admite `aria-label`: el rótulo va como texto oculto y
          la cifra es el contenido, que un lector de pantalla lee al pasar. */}
      <span className="sr-only">Tiempo transcurrido: </span>
      {formatoTranscurrido(desde, ahora)}
    </p>
  );
}

export default function TimerPage() {
  const [activeEntries, setActiveEntries] = useState<TimerEntry[]>([]);
  const [leads, setLeads] = useState<LeadSummary[]>([]);
  const [selectedLead, setSelectedLead] = useState('');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchActive = useCallback(async () => {
    try {
      const data = await adminFetch<TimerEntry[]>('/api/admin/timer');
      setActiveEntries(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los timers activos.'
      );
    }
  }, []);

  const fetchLeads = useCallback(async () => {
    try {
      const data = await adminFetch<LeadSummary[]>('/api/admin/leads/list');
      setLeads(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron cargar los clientes.'
      );
    }
  }, []);

  useEffect(() => {
    Promise.all([fetchActive(), fetchLeads()]).finally(() => setLoading(false));
  }, [fetchActive, fetchLeads]);

  const handleStart = async () => {
    if (!selectedLead || busy) return;
    setBusy('start');
    setError('');

    try {
      await adminFetch('/api/admin/timer', {
        method: 'POST',
        body: JSON.stringify({
          action: 'start',
          projectId: selectedLead,
          description,
        }),
      });
      setDescription('');
      await fetchActive();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo iniciar el timer.'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleStop = async (id: string) => {
    setBusy(id);
    setError('');

    try {
      await adminFetch('/api/admin/timer', {
        method: 'POST',
        body: JSON.stringify({ action: 'stop', entryId: id }),
      });
      await fetchActive();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudo detener el timer.'
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Cronómetro"
        description="Horas facturables por proyecto."
        actions={
          <AdminButton
            onClick={fetchActive}
            icon={<RefreshCw size={18} className="shrink-0" />}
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

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[22rem_minmax(0,1fr)] lg:gap-5">
        <Panel title="Nueva sesión">
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              void handleStart();
            }}
          >
            <Select
              label="Cliente o proyecto"
              value={selectedLead}
              onChange={(event) => setSelectedLead(event.target.value)}
              placeholder="Seleccionar cliente..."
              options={leads.map((lead) => ({
                value: lead.id,
                label: `${lead.name}${lead.company ? ` — ${lead.company}` : ''}`,
              }))}
            />

            <Input
              label="Objetivo de la actividad"
              type="text"
              placeholder="Ej: Optimización de performance React..."
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />

            <AdminButton
              type="submit"
              disabled={!selectedLead || busy !== null}
              variant="primary"
              className="w-full"
              icon={
                busy === 'start' ? (
                  <Loader2 size={18} className="shrink-0 animate-spin" />
                ) : (
                  <Play size={18} className="shrink-0" />
                )
              }
            >
              Activar cronómetro
            </AdminButton>

            <p className="border-t border-admin-line pt-3 text-xs leading-relaxed text-text-muted">
              Tip: el enfoque profundo de 90 minutos maximiza la calidad del código Next.js.
            </p>
          </form>
        </Panel>

        <Panel
          title="Operaciones en curso"
          description={`${activeEntries.length} ${activeEntries.length === 1 ? 'activa' : 'activas'}`}
          padding="none"
        >
          {loading ? (
            <SkeletonRegion
              loading
              label="timers"
              className="p-4 md:p-5"
              skeleton={<SkeletonText lines={3} />}
            >
              {null}
            </SkeletonRegion>
          ) : activeEntries.length === 0 ? (
            <div className="p-4 md:p-5">
              <EmptyState
                icon={<Clock size={24} />}
                title="Sin sesiones en curso"
                description="Inicia una sesión para comenzar el rastreo de tiempo."
              />
            </div>
          ) : (
            <ul className="divide-y divide-admin-line">
              {activeEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-4 py-4 md:px-5"
                >
                  <div className="min-w-0 flex-1 basis-60 space-y-2">
                    <Contador desde={entry.started_at} />
                    <div className="min-w-0">
                      <p className="break-words text-sm font-semibold text-admin-ink">
                        {entry.leads?.name || 'Procesando...'}
                        <span className="ml-2 text-xs font-normal text-text-muted">
                          {entry.leads?.company || 'Freelance'}
                        </span>
                      </p>
                      <p className="mt-1 break-words text-xs text-text-muted">
                        {entry.description || 'Tarea sin descripción técnica'}
                      </p>
                      <p className="mt-1 text-xs text-text-muted">
                        Inicio:{' '}
                        <span className="admin-num">
                          {new Date(entry.started_at).toLocaleTimeString('es-CO', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </p>
                    </div>
                  </div>

                  <AdminButton
                    variant="danger"
                    onClick={() => handleStop(entry.id)}
                    disabled={busy !== null}
                    aria-label={`Detener timer de ${entry.leads?.name || 'la tarea'}`}
                    icon={
                      busy === entry.id ? (
                        <Loader2 size={18} className="shrink-0 animate-spin" />
                      ) : (
                        <Square size={18} className="shrink-0" />
                      )
                    }
                  >
                    Detener
                  </AdminButton>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}
