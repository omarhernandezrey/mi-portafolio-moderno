'use client';

/**
 * Acciones del detalle de una conversación del bot: escribir al cliente por
 * WhatsApp y borrar la conversación (con confirmación; el lead se conserva).
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { MessageCircle, Trash2 } from 'lucide-react';
import { AdminButton, ConfirmDialog, adminButtonClasses } from '@/components/admin/ui';
import { useAdminToast } from '@/hooks/useAdminToast';
import { AdminApiError, adminFetch } from '@/lib/admin/client-fetch';

interface AccionesConversacionProps {
  conversacionId: string;
  /** `wa.me` ya construido en el servidor; null si no hay celular válido. */
  enlaceWhatsApp: string | null;
  tieneLead: boolean;
  puedeBorrar: boolean;
}

export default function AccionesConversacion({
  conversacionId,
  enlaceWhatsApp,
  tieneLead,
  puedeBorrar,
}: AccionesConversacionProps) {
  const [confirmando, setConfirmando] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const router = useRouter();
  const toast = useAdminToast();

  async function borrar() {
    setBorrando(true);
    try {
      await adminFetch(`/api/admin/bot/conversaciones/${conversacionId}`, { method: 'DELETE' });
      toast.success('Conversación borrada');
      router.push('/admin/bot');
      router.refresh();
    } catch (error) {
      // 404: ya no existe (otra pestaña la borró). El resultado es el que se pedía.
      if (error instanceof AdminApiError && error.status === 404) {
        toast.success('La conversación ya estaba borrada');
        router.push('/admin/bot');
        router.refresh();
        return;
      }
      toast.error(error instanceof Error ? error.message : 'No se pudo borrar la conversación');
      setBorrando(false);
      setConfirmando(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      {enlaceWhatsApp ? (
        <a
          href={enlaceWhatsApp}
          target="_blank"
          rel="noopener noreferrer"
          className={adminButtonClasses({ variant: 'primary', size: 'md', className: 'justify-center' })}
        >
          <MessageCircle size={18} aria-hidden="true" className="shrink-0" />
          Escribir por WhatsApp
        </a>
      ) : (
        <p className="text-xs text-text-muted">Sin celular válido: no hay enlace de WhatsApp.</p>
      )}

      {puedeBorrar && (
        <AdminButton
          variant="danger"
          size="md"
          className="justify-center"
          icon={<Trash2 size={18} aria-hidden="true" className="shrink-0" />}
          onClick={() => setConfirmando(true)}
        >
          Borrar conversación
        </AdminButton>
      )}

      <ConfirmDialog
        open={confirmando}
        onClose={() => (borrando ? undefined : setConfirmando(false))}
        onConfirm={() => void borrar()}
        title="¿Borrar esta conversación?"
        description={
          tieneLead
            ? 'Se borran la conversación y todos sus mensajes. El lead se conserva sin el enlace a la transcripción. No se puede deshacer.'
            : 'Se borran la conversación y todos sus mensajes. No se puede deshacer.'
        }
        confirmLabel="Borrar"
        tone="danger"
        busy={borrando}
      />
    </div>
  );
}
