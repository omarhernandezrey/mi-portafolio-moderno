"use client";

import React, { useState, useEffect } from 'react';
import { Loader2, Plus, Send, Trash2 } from 'lucide-react';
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
  Select,
  Textarea,
} from '@/components/admin/ui';

export default function NewInvoicePage() {
  const router = useRouter();
  const toast = useAdminToast();
  const [leads, setLeads] = useState<{ id: string; name: string; company?: string }[]>([]);
  const [submitting, setSubmitting] = useState(false);
  
  // Inicializador perezoso: `useState(expr)` evalúa `expr` en CADA render
  // aunque solo use el valor del primero, así que `Date.now()` se llamaba de
  // más en cada repintado del formulario. Con la función solo se ejecuta al
  // montar, que es cuando de verdad se quiere fijar la fecha por defecto.
  const [formData, setFormData] = useState(() => ({
    lead_id: '',
    due_date: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    currency: 'USD',
    notes: '',
    items: [{ description: '', quantity: 1, price: 0 }]
  }));

  useEffect(() => {
    async function fetchLeads() {
      try {
        const data = await adminFetch<{ id: string; name: string; company?: string }[]>(
          '/api/admin/leads/list'
        );
        setLeads(Array.isArray(data) ? data : []);
      } catch (err) {
        console.error('Error fetching leads:', err);
        toast.warning('Error al cargar leads');
      }
    }
    fetchLeads();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addItem = () => {
    setFormData({
      ...formData,
      items: [...formData.items, { description: '', quantity: 1, price: 0 }]
    });
  };

  const removeItem = (index: number) => {
    const newItems = [...formData.items];
    newItems.splice(index, 1);
    setFormData({ ...formData, items: newItems });
  };

  const updateItem = (index: number, field: 'description' | 'quantity' | 'price', value: string | number) => {
    const newItems = [...formData.items];
    const item = { ...newItems[index] };
    
    if (field === 'description') {
      item.description = value as string;
    } else if (field === 'quantity') {
      item.quantity = value as number;
    } else if (field === 'price') {
      item.price = value as number;
    }
    
    newItems[index] = item;
    setFormData({ ...formData, items: newItems });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    try {
      await adminFetch('/api/admin/invoices/generate', {
        method: 'POST',
        body: JSON.stringify(formData),
      });
      toast.success('Factura generada correctamente');
      router.push('/admin/invoices');
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al generar factura');
    } finally {
      setSubmitting(false);
    }
  };

  const subtotal = formData.items.reduce((acc, item) => acc + (item.quantity * item.price), 0);

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        back={{ href: '/admin/invoices', label: 'Facturación' }}
        title="Generar factura"
        description="Crea un documento de cobro profesional para tu cliente."
      />

      <AdminCard padding="large">
        <form onSubmit={handleSubmit} className="space-y-5">
          <FormSection title="Cliente" description="A quién se le cobra y hasta cuándo.">
            <Select
              label="Cliente / Proyecto"
              required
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
            <Input
              label="Fecha Vencimiento"
              type="date"
              required
              value={formData.due_date}
              onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
            />
          </FormSection>

          <FormSection title="Ítems / Servicios" description="Cada línea suma al total de la factura.">
            <div className="space-y-3 sm:col-span-2">
              {formData.items.map((item, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-2 items-end gap-3 rounded-field border border-admin-line bg-admin-raised p-3 sm:grid-cols-[minmax(0,1fr)_5rem_8rem_7rem_auto]"
                >
                  <div className="col-span-2 sm:col-span-1">
                    <Input
                      label="Descripción"
                      hideLabel
                      type="text"
                      placeholder="Descripción del servicio"
                      required
                      aria-label="Descripción del servicio"
                      value={item.description}
                      onChange={(e) => updateItem(idx, 'description', e.target.value)}
                    />
                  </div>
                  <Input
                    label="Cant."
                    type="number"
                    min="1"
                    aria-label="Cantidad"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, 'quantity', parseInt(e.target.value) || 1)}
                  />
                  <Input
                    label="Precio"
                    type="number"
                    step="0.01"
                    placeholder="Precio"
                    aria-label="Precio unitario"
                    value={item.price}
                    onChange={(e) => updateItem(idx, 'price', parseFloat(e.target.value) || 0)}
                  />
                  <div className="col-span-2 flex min-h-11 items-center justify-between gap-3 sm:col-span-1 sm:justify-end">
                    <span className="text-2xs font-semibold uppercase tracking-[0.06em] text-text-muted sm:hidden">
                      Importe
                    </span>
                    <span className="admin-num text-sm font-semibold text-admin-ink">
                      ${(item.quantity * item.price).toFixed(2)}
                    </span>
                  </div>
                  {formData.items.length > 1 ? (
                    <AdminButton
                      type="button"
                      variant="ghost"
                      onClick={() => removeItem(idx)}
                      aria-label="Eliminar ítem"
                      className="col-span-2 sm:col-span-1"
                      icon={<Trash2 size={20} className="shrink-0 text-admin-danger" aria-hidden="true" />}
                    >
                      <span className="sm:sr-only">Quitar ítem</span>
                    </AdminButton>
                  ) : (
                    <span aria-hidden className="hidden sm:block" />
                  )}
                </div>
              ))}
              <AdminButton
                type="button"
                onClick={addItem}
                icon={<Plus size={18} className="shrink-0" aria-hidden="true" />}
              >
                Añadir Ítem
              </AdminButton>
            </div>
          </FormSection>

          <FormSection title="Cobro" description="Instrucciones de pago y resumen del total.">
            <div className="sm:col-span-2 grid gap-5 lg:grid-cols-[minmax(0,1fr)_16rem] lg:items-start">
              <Textarea
                label="Notas / Instrucciones de pago"
                rows={4}
                placeholder="Ej: Favor consignar a la cuenta Nequi..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <dt className="text-text-muted">Subtotal</dt>
                  <dd className="admin-num text-admin-ink">${subtotal.toFixed(2)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-muted">Impuestos (0%)</dt>
                  <dd className="admin-num text-admin-ink">$0.00</dd>
                </div>
                <div className="flex justify-between border-t border-admin-line pt-2 text-base font-semibold">
                  <dt className="text-admin-ink">TOTAL</dt>
                  <dd className="admin-num text-admin-ink">${subtotal.toFixed(2)}</dd>
                </div>
              </dl>
            </div>
          </FormSection>

          <FormActions>
            <AdminButtonLink href="/admin/invoices">Cancelar</AdminButtonLink>
            <AdminButton
              type="submit"
              variant="primary"
              disabled={submitting || subtotal <= 0 || !formData.lead_id}
              icon={
                submitting ? (
                  <Loader2 className="shrink-0 animate-spin" size={18} aria-hidden="true" />
                ) : (
                  <Send size={18} className="shrink-0" aria-hidden="true" />
                )
              }
            >
              Generar y Enviar Factura
            </AdminButton>
          </FormActions>
        </form>
      </AdminCard>
    </div>
  );
}
