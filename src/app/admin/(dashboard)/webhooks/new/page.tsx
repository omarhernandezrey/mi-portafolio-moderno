'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, Loader2, Eye, EyeOff, RefreshCw } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  Checkbox,
  FormActions,
  FormSection,
  Input,
  PageHeader,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

const ALL_EVENTS = [
  { value: 'lead.created', label: 'Lead creado', desc: 'Cuando un nuevo lead se registra' },
  { value: 'lead.updated', label: 'Lead actualizado', desc: 'Cambio de estado o datos del lead' },
  { value: 'lead.paid', label: 'Lead pagado', desc: 'Cuando un lead marca pago completado' },
  { value: 'ticket.created', label: 'Ticket creado', desc: 'Nuevo ticket de soporte' },
  { value: 'ticket.closed', label: 'Ticket cerrado', desc: 'Cuando se cierra un ticket' },
  { value: 'invoice.created', label: 'Factura generada', desc: 'Nueva factura emitida' },
  { value: 'subscriber.confirmed', label: 'Suscriptor confirmado', desc: 'Confirmación de email del newsletter' },
  { value: 'ping', label: 'Ping (test)', desc: 'Solo para verificar conectividad' },
];

function generateSecret(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  return Array.from({ length: 48 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

export default function NewWebhookPage() {
  const router = useRouter();
  const [url, setUrl] = useState('');
  const [selectedEvents, setSelectedEvents] = useState<string[]>(['ping']);
  const [secret, setSecret] = useState(generateSecret());
  const [showSecret, setShowSecret] = useState(false);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const toggleEvent = (event: string) => {
    setSelectedEvents(prev =>
      prev.includes(event) ? prev.filter(e => e !== event) : [...prev, event]
    );
  };

  const selectAll = () => setSelectedEvents(ALL_EVENTS.map(e => e.value));
  const clearAll = () => setSelectedEvents([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url) { setError('La URL es obligatoria.'); return; }
    if (selectedEvents.length === 0) { setError('Selecciona al menos un evento.'); return; }
    setError('');
    setLoading(true);

    try {
      await adminFetch('/api/admin/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url, events: selectedEvents, secret }),
      });

      setDone(true);
      setTimeout(() => router.push('/admin/webhooks'), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el webhook.');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div
        role="status"
        className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center"
      >
        <CheckCircle size={32} className="text-admin-success" aria-hidden="true" />
        <div>
          <h2 className="text-xl font-bold text-admin-ink">Webhook creado</h2>
          <p className="mt-1 text-sm text-text-muted">Redirigiendo a webhooks...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-4 lg:space-y-5">
      <PageHeader
        title="Nuevo webhook"
        description="Envía eventos del CRM a una URL externa firmada con HMAC."
        back={{ href: '/admin/webhooks', label: 'webhooks' }}
      />

      <AdminCard padding="large">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection
            title="Endpoint"
            description="Dónde se envían los eventos y cómo se firman."
            columns={1}
          >
            <Input
              label="URL de destino"
              type="url"
              value={url}
              onChange={e => setUrl(e.target.value)}
              placeholder="https://hooks.zapier.com/hooks/catch/..."
              hint="Solo https, puerto 443, accesible públicamente."
              required
              className="font-mono"
            />

            <div className="space-y-2">
              <Input
                label="Secreto HMAC-SHA256"
                type={showSecret ? 'text' : 'password'}
                value={secret}
                onChange={e => setSecret(e.target.value)}
                autoComplete="off"
                className="font-mono"
                hint={
                  <>
                    Úsalo en tu endpoint para verificar la firma del header{' '}
                    <code className="admin-num text-admin-ink">X-Webhook-Signature</code>.
                  </>
                }
              />
              <div className="flex flex-wrap gap-2">
                <AdminButton
                  type="button"
                  onClick={() => setShowSecret(!showSecret)}
                  aria-pressed={showSecret}
                  icon={showSecret ? <EyeOff size={18} className="shrink-0" /> : <Eye size={18} className="shrink-0" />}
                >
                  {showSecret ? 'Ocultar secreto' : 'Mostrar secreto'}
                </AdminButton>
                <AdminButton
                  type="button"
                  onClick={() => setSecret(generateSecret())}
                  icon={<RefreshCw size={18} className="shrink-0" />}
                >
                  Regenerar
                </AdminButton>
              </div>
            </div>
          </FormSection>

          <FormSection
            title="Eventos"
            description={
              <>
                <span className="admin-num">{selectedEvents.length}</span>{' '}
                {selectedEvents.length === 1 ? 'seleccionado' : 'seleccionados'} de{' '}
                <span className="admin-num">{ALL_EVENTS.length}</span>.
              </>
            }
            columns={1}
          >
            <div className="flex flex-wrap gap-2">
              <AdminButton type="button" size="sm" variant="ghost" onClick={selectAll}>
                Seleccionar todos
              </AdminButton>
              <AdminButton type="button" size="sm" variant="ghost" onClick={clearAll}>
                Quitar todos
              </AdminButton>
            </div>
            <div className="divide-y divide-admin-line rounded-field border border-admin-line px-3">
              {ALL_EVENTS.map(event => (
                <Checkbox
                  key={event.value}
                  label={event.label}
                  hint={
                    <>
                      {event.desc} <span className="admin-num text-admin-ink">{event.value}</span>
                    </>
                  }
                  checked={selectedEvents.includes(event.value)}
                  onChange={() => toggleEvent(event.value)}
                />
              ))}
            </div>
          </FormSection>

          {error && (
            <div
              role="alert"
              className="rounded-field border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger"
            >
              {error}
            </div>
          )}

          <FormActions note="La URL es obligatoria y hace falta al menos un evento.">
            <AdminButtonLink href="/admin/webhooks">Cancelar</AdminButtonLink>
            <AdminButton
              type="submit"
              variant="primary"
              disabled={loading}
              icon={
                loading ? (
                  <Loader2 size={18} className="shrink-0 animate-spin" />
                ) : (
                  <CheckCircle size={18} className="shrink-0" />
                )
              }
            >
              {loading ? 'Guardando...' : 'Crear webhook'}
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}
