"use client";

import React, { useState } from 'react';
import { Save, Loader2 } from 'lucide-react';
import { AdminButton, Select } from '@/components/admin/ui';
import { useRouter } from 'next/navigation';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';

interface IndustrySelectorProps {
  leadId: string;
  currentIndustry?: string;
  /** Si false, se muestra la industria actual sin poder editarla (rol viewer). */
  canEdit?: boolean;
}

export default function IndustrySelector({ leadId, currentIndustry, canEdit = true }: IndustrySelectorProps) {
  const [industry, setIndustry] = useState(currentIndustry || '');
  const [loading, setLoading] = useState(false);
  const router = useRouter();
  const toast = useAdminToast();

  const industries = [
    { id: 'startup', name: 'Startup / MVP' },
    { id: 'ecommerce', name: 'E-commerce' },
    { id: 'landing', name: 'Landing Page' },
    { id: 'automation', name: 'Automatización / Dashboard' },
    { id: 'clinica-dental', name: 'Salud / Servicios Profesionales' },
    { id: 'General', name: 'General / Otro' },
  ];

  const handleSave = async () => {
    if (!industry) {
      toast.warning('Debes seleccionar una industria antes de guardar');
      return;
    }

    if (industry === currentIndustry) {
      toast.info('No hay cambios para guardar');
      return;
    }

    setLoading(true);
    try {
      await adminFetch(`/api/admin/leads/${leadId}/industry`, {
        method: 'PATCH',
        body: JSON.stringify({ industry }),
      });

      toast.success('Industria guardada correctamente');
      router.refresh();
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Error al guardar la industria');
    } finally {
      setLoading(false);
    }
  };

  const nombreActual = currentIndustry
    ? (industries.find((i) => i.id === currentIndustry)?.name || currentIndustry)
    : null;

  // El estado se dice con texto y color de estado, sin puntos decorativos.
  const estadoActual = (prefijo: string) =>
    nombreActual ? (
      <p className="text-sm text-admin-ink">
        {prefijo}
        <span className="font-semibold text-admin-success">{nombreActual}</span>
      </p>
    ) : (
      <p className="text-sm">
        <span className="font-semibold text-admin-warning">Sin industria asignada</span>
      </p>
    );

  if (!canEdit) return estadoActual('Industria: ');

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <Select
          label="Industria"
          hideLabel
          containerClassName="min-w-0 sm:flex-1"
          value={industry}
          onChange={(e) => setIndustry(e.target.value)}
          options={[
            { value: '', label: 'Seleccionar industria...' },
            ...industries.map((ind) => ({ value: ind.id, label: ind.name })),
          ]}
        />
        <AdminButton
          onClick={handleSave}
          disabled={loading}
          icon={
            loading ? (
              <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" />
            ) : (
              <Save size={18} aria-hidden="true" className="shrink-0" />
            )
          }
        >
          Guardar
        </AdminButton>
      </div>
      {estadoActual('Actual: ')}
    </div>
  );
}
