"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, XCircle, Archive, Loader2 } from 'lucide-react';
import { AdminButton } from '@/components/admin/ui';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';
import { pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

interface LeadActionsProps {
  leadId: string;
  currentStatus: string;
  /** Si false, se muestran los estados sin controles de escritura (rol viewer). */
  canEdit?: boolean;
}

export default function LeadActions({ leadId, currentStatus, canEdit = true }: LeadActionsProps) {
  const [loading, setLoading] = useState<string | null>(null);
  const router = useRouter();
  const toast = useAdminToast();

  async function updateStatus(status: string) {
    if (!leadId) {
      toast.error('ID de lead no válido');
      return;
    }

    setLoading(status);
    try {
      await adminFetch(`/api/admin/leads/${leadId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });

      const statusMessages: Record<string, string> = {
        contacted: 'Lead marcado como contactado',
        lost: 'Lead marcado como perdido',
        archived: 'Lead archivado correctamente',
      };

      toast.success(statusMessages[status] || 'Estado actualizado');
      router.refresh();
      // El lead deja de ser «nuevo»: la campana no debe seguir contándolo hasta el próximo sondeo.
      pedirActualizarAvisos();
    } catch (error) {
      console.error('Error updating lead status:', error);
      const message = error instanceof Error ? error.message : 'Error al actualizar estado';
      toast.error(message);
    } finally {
      setLoading(null);
    }
  }

  if (!leadId) {
    return (
      <div className="rounded-field border border-admin-danger/30 bg-admin-danger/10 p-4 text-xs text-admin-danger">
        Error: No se pudo cargar el ID del lead
      </div>
    );
  }

  const normalizedStatus = currentStatus?.toLowerCase() || 'new';

  if (!canEdit) {
    return (
      <div className="rounded-field border border-admin-line bg-admin-raised p-4 text-center text-xs text-text-muted">
        Tu rol no tiene permiso para cambiar el estado de este lead
      </div>
    );
  }

  const icono = (clave: string, normal: React.ReactNode) =>
    loading === clave ? <Loader2 size={18} aria-hidden="true" className="shrink-0 animate-spin" /> : normal;

  return (
    <div className="flex flex-col gap-2">
      {normalizedStatus !== 'contacted' && normalizedStatus !== 'paid' && (
        <AdminButton
          onClick={() => updateStatus('contacted')}
          disabled={loading !== null}
          icon={icono('contacted', <CheckCircle2 size={18} aria-hidden="true" className="shrink-0" />)}
          className="w-full"
        >
          {loading === 'contacted' ? 'Procesando...' : 'Confirmar contacto'}
        </AdminButton>
      )}

      {normalizedStatus !== 'lost' && normalizedStatus !== 'paid' && (
        <AdminButton
          variant="danger"
          onClick={() => updateStatus('lost')}
          disabled={loading !== null}
          icon={icono('lost', <XCircle size={18} aria-hidden="true" className="shrink-0" />)}
          className="w-full"
        >
          {loading === 'lost' ? 'Procesando...' : 'Marcar como perdido'}
        </AdminButton>
      )}

      {normalizedStatus !== 'archived' && (
        <AdminButton
          variant="ghost"
          onClick={() => updateStatus('archived')}
          disabled={loading !== null}
          icon={icono('archived', <Archive size={18} aria-hidden="true" className="shrink-0" />)}
          className="w-full"
        >
          {loading === 'archived' ? 'Procesando...' : 'Archivar lead'}
        </AdminButton>
      )}

      {normalizedStatus === 'archived' && (
        <div className="rounded-field border border-admin-line bg-admin-raised p-4 text-center text-xs text-text-muted">
          Lead archivado - No hay acciones disponibles
        </div>
      )}
    </div>
  );
}
