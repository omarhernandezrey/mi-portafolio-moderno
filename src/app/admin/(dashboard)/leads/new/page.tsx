'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle, Loader2 } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  AdminCard,
  EmptyState,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  Segmented,
  Select,
  Textarea,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';

const SERVICE_OPTIONS = [
  'Desarrollo Web Full Stack',
  'Landing Page / Sitio Corporativo',
  'E-commerce / Tienda Online',
  'API REST / Backend',
  'Integración de IA / Chatbot',
  'Consultoría Técnica',
  'Mantenimiento / Soporte',
  'Otro',
];

const TIMELINE_OPTIONS = [
  'Inmediato (esta semana)',
  '1-2 semanas',
  '1 mes',
  '2-3 meses',
  '+3 meses',
  'Sin fecha definida',
];

const INDUSTRY_OPTIONS = [
  'Tecnología',
  'E-commerce',
  'Salud',
  'Educación',
  'Finanzas',
  'Inmobiliaria',
  'Restaurantes / Gastronomía',
  'Logística',
  'Legal',
  'Marketing / Publicidad',
  'Otro',
];

interface FormData {
  name: string;
  email: string;
  phone: string;
  company: string;
  budget: string;
  timeline: string;
  service_requested: string;
  notes: string;
  type: 'client' | 'recruiter' | 'other';
  status: 'new' | 'contacted' | 'paid' | 'lost' | 'cold' | 'archived';
  industry: string;
}

const TYPE_OPTIONS = [
  { value: 'client', label: 'Cliente' },
  { value: 'recruiter', label: 'Reclutador' },
  { value: 'other', label: 'Otro' },
] as const satisfies readonly { value: FormData['type']; label: string }[];

const STATUS_OPTIONS = [
  { value: 'new', label: 'Nuevo' },
  { value: 'contacted', label: 'Contactado' },
  { value: 'cold', label: 'Sin Acción' },
];

const INITIAL: FormData = {
  name: '',
  email: '',
  phone: '',
  company: '',
  budget: '',
  timeline: '',
  service_requested: '',
  notes: '',
  type: 'client',
  status: 'new',
  industry: '',
};

export default function NewLeadPage() {
  const router = useRouter();
  const [form, setForm] = useState<FormData>(INITIAL);
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  const set = (k: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setForm(prev => ({ ...prev, [k]: e.target.value }));

  const opciones = (valores: readonly string[]) => [
    { value: '', label: 'Seleccionar...' },
    ...valores.map((v) => ({ value: v, label: v })),
  ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.email) {
      setError('Nombre y email son obligatorios.');
      return;
    }
    setError('');
    setLoading(true);

    try {
      const lead = await adminFetch<{ id: string }>('/api/admin/leads', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          phone: form.phone || undefined,
          company: form.company || undefined,
          budget: form.budget || undefined,
          timeline: form.timeline || undefined,
          service_requested: form.service_requested || undefined,
          notes: form.notes || undefined,
          industry: form.industry || undefined,
        }),
      });

      setDone(true);
      setTimeout(() => router.push(`/admin/leads/${lead.id}`), 1200);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al crear el lead.');
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="mx-auto max-w-3xl" role="status">
        <EmptyState
          icon={<CheckCircle size={20} aria-hidden="true" />}
          title="Lead creado"
          description="Redirigiendo al perfil..."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: '/admin/leads', label: 'Leads' }}
        title="Nuevo lead"
        description="Registra una oportunidad comercial a mano."
      />

      <AdminCard padding="large">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection title="Identidad" description="Quién es y cómo contactarle.">
            <Input
              label="Nombre completo"
              name="name"
              value={form.name}
              onChange={set('name')}
              placeholder="Juan García"
              required
              autoComplete="name"
            />
            <Input
              label="Email"
              name="email"
              type="email"
              value={form.email}
              onChange={set('email')}
              placeholder="juan@empresa.com"
              required
              autoComplete="email"
            />
            <Input
              label="Teléfono / WhatsApp"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={set('phone')}
              placeholder="+57 300 123 4567"
              autoComplete="tel"
            />
            <Input
              label="Empresa / Organización"
              name="company"
              value={form.company}
              onChange={set('company')}
              placeholder="Startup SAS"
              autoComplete="organization"
            />
            <div className="flex flex-col gap-1.5">
              <span className="text-label font-semibold text-admin-ink">Tipo de contacto</span>
              <Segmented
                ariaLabel="Tipo de contacto"
                value={form.type}
                onChange={(type) => setForm(prev => ({ ...prev, type }))}
                options={TYPE_OPTIONS}
                className="self-start"
              />
            </div>
            <Select
              label="Estado inicial"
              name="status"
              value={form.status}
              onChange={set('status')}
              options={STATUS_OPTIONS}
            />
          </FormSection>

          <FormSection title="Proyecto" description="Qué necesita y con qué plazo y presupuesto.">
            <Select
              label="Servicio solicitado"
              name="service_requested"
              value={form.service_requested}
              onChange={set('service_requested')}
              options={opciones(SERVICE_OPTIONS)}
            />
            <Select
              label="Industria / Sector"
              name="industry"
              value={form.industry}
              onChange={set('industry')}
              options={opciones(INDUSTRY_OPTIONS)}
            />
            <Input
              label="Presupuesto estimado"
              name="budget"
              value={form.budget}
              onChange={set('budget')}
              placeholder="$1,000 - $3,000 USD"
            />
            <Select
              label="Timeline / Urgencia"
              name="timeline"
              value={form.timeline}
              onChange={set('timeline')}
              options={opciones(TIMELINE_OPTIONS)}
            />
          </FormSection>

          <FormSection title="Notas internas" description="Contexto que solo ves tú." columns={1}>
            <Textarea
              label="Notas"
              name="notes"
              value={form.notes}
              onChange={set('notes')}
              rows={4}
              placeholder="Contexto adicional, referencias, cómo llegó este contacto..."
            />
          </FormSection>

          {error && (
            <div role="alert" className="rounded-field border border-admin-danger/30 bg-admin-danger/10 px-4 py-3 text-sm text-admin-danger">
              {error}
            </div>
          )}

          <FormActions note="Nombre y email son obligatorios.">
            <AdminButtonLink href="/admin/leads">Cancelar</AdminButtonLink>
            <AdminButton
              type="submit"
              variant="primary"
              disabled={loading}
              icon={
                loading ? (
                  <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" />
                ) : (
                  <CheckCircle size={18} aria-hidden="true" className="shrink-0" />
                )
              }
            >
              {loading ? 'Guardando...' : 'Crear Lead'}
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}
