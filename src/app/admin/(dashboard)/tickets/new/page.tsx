"use client";

import React, { useState, useEffect } from 'react';
import { Loader2, Send } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Segmented,
  Select,
  Textarea,
} from '@/components/admin/ui';

export default function NewTicketPage() {
  const router = useRouter();
  const toast = useAdminToast();
  const [leads, setLeads] = useState<{ id: string; name: string; company?: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  
  const [formData, setFormData] = useState({
    lead_id: '',
    title: '',
    priority: 'medium',
    content: ''
  });

  useEffect(() => {
    async function fetchLeads() {
      try {
        const data = await adminFetch<{ id: string; name: string; company?: string }[]>(
          '/api/admin/leads/list'
        );
        setLeads(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Error fetching leads:', err);
        toast.warning('Error al cargar la lista de leads');
      }
    }
    fetchLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!formData.title.trim()) {
      toast.warning('El título es obligatorio');
      return;
    }

    if (!formData.content.trim()) {
      toast.warning('La descripción es obligatoria');
      return;
    }

    setSubmitting(true);
    try {
      const ticket = await adminFetch<{ id: string }>('/api/tickets', {
        method: 'POST',
        body: JSON.stringify(formData),
      });
      toast.success('Ticket creado correctamente');
      router.push(`/admin/tickets/${ticket.id}`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al crear ticket');
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: '/admin/tickets', label: 'Tickets' }}
        title="Nuevo ticket"
        description="Registra un nuevo requerimiento de soporte."
      />

      <AdminCard padding="large">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection title="Cliente" description="A quién pertenece el requerimiento." columns={1}>
            <Select
              label="Cliente / Lead (Opcional)"
              value={formData.lead_id}
              onChange={(e) => setFormData({ ...formData, lead_id: e.target.value })}
              options={[
                { value: '', label: 'Selecciona un cliente...' },
                ...leads.map((lead) => ({
                  value: lead.id,
                  label: `${lead.name}${lead.company ? ` (${lead.company})` : ''}`,
                })),
              ]}
            />
          </FormSection>

          <FormSection title="Requerimiento" description="Qué ocurre y qué tan urgente es." columns={1}>
            <Input
              label="Asunto / Título"
              type="text"
              required
              placeholder="Ej: Error en pasarela de pagos"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            />
            <div className="space-y-1.5">
              <span className="block text-label font-medium text-admin-ink">Prioridad</span>
              <Segmented
                ariaLabel="Prioridad"
                value={formData.priority}
                onChange={(priority) => setFormData({ ...formData, priority })}
                options={[
                  { value: 'low', label: 'Baja' },
                  { value: 'medium', label: 'Media' },
                  { value: 'high', label: 'Alta' },
                  { value: 'urgent', label: 'Urgente' },
                ]}
              />
            </div>
            <Textarea
              label="Descripción del problema"
              required
              rows={6}
              placeholder="Describe detalladamente el requerimiento..."
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
            />
          </FormSection>

          <FormActions>
            <AdminButtonLink href="/admin/tickets">Cancelar</AdminButtonLink>
            <AdminButton
              type="submit"
              variant="primary"
              disabled={submitting}
              icon={
                submitting ? (
                  <Loader2 className="shrink-0 animate-spin" size={18} aria-hidden="true" />
                ) : (
                  <Send size={18} className="shrink-0" aria-hidden="true" />
                )
              }
            >
              Crear ticket
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}
