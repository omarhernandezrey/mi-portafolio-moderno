'use client';

/**
 * Señal «en vivo» de la bandeja del bot (9.11, criterio #6 de 9.15).
 *
 * Realtime solo AVISA que algo cambió: ante cada evento se pide al servidor
 * que vuelva a renderizar la página (`router.refresh()`), que lee con el
 * service role. El contenido que llega por el canal nunca se pinta.
 * Si el canal no conecta, o la sesión no puede recibir eventos (Realtime
 * aplica RLS: solo `assistant`, u `owner` con MFA), se refresca cada 15 s.
 *
 * En el detalle solo se escuchan los mensajes nuevos de esa conversación, no
 * los cambios de la fila: abrirla escribe `read_at`, y escuchar esa escritura
 * hacía que la página se refrescara a sí misma.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

const MARGEN_MS = 500;
const RESPALDO_MS = 15_000;

type EstadoCanal = 'conectando' | 'en_vivo' | 'respaldo';

interface BandejaEnVivoProps {
  /** Si se da, solo escucha esa conversación (vista de detalle). */
  conversacionId?: string;
  /** La sesión puede recibir eventos de Realtime (`recibeEventosEnVivo`). */
  enVivo: boolean;
}

export default function BandejaEnVivo({ conversacionId, enVivo }: BandejaEnVivoProps) {
  const router = useRouter();
  const [estado, setEstado] = useState<EstadoCanal>(enVivo ? 'conectando' : 'respaldo');
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    // En la bandeja, un cambio puede mover el contador de la campana. En el
    // detalle NO se pide: correría contra `marcarLeida` y podría sumar uno y
    // anunciar la conversación que se está mirando (eso ya lo hace `SincronizarAvisos`).
    const refrescarTodo = () => {
      router.refresh();
      if (!conversacionId) pedirActualizarAvisos();
    };

    if (!enVivo) {
      setEstado('respaldo');
      const soloRespaldo = setInterval(refrescarTodo, RESPALDO_MS);
      return () => clearInterval(soloRespaldo);
    }

    const supabase = createClient();
    let activo = true;
    let intervalo: ReturnType<typeof setInterval> | null = null;

    const refrescar = () => {
      if (temporizador.current) clearTimeout(temporizador.current);
      temporizador.current = setTimeout(refrescarTodo, MARGEN_MS);
    };
    const activarRespaldo = () => {
      setEstado('respaldo');
      if (!intervalo) intervalo = setInterval(refrescarTodo, RESPALDO_MS);
    };

    let canal = supabase.channel(conversacionId ? `bot-conversacion-${conversacionId}` : 'bot-bandeja');
    if (conversacionId) {
      canal = canal.on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversacionId}` },
        refrescar,
      );
    } else {
      canal = canal
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, refrescar)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations' }, refrescar);
    }

    canal.subscribe((status) => {
        if (!activo) return;
        if (status === 'SUBSCRIBED') {
          setEstado('en_vivo');
          if (intervalo) {
            clearInterval(intervalo);
            intervalo = null;
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
          activarRespaldo();
        }
      });

    return () => {
      activo = false;
      if (temporizador.current) clearTimeout(temporizador.current);
      if (intervalo) clearInterval(intervalo);
      intervalo = null;
      void supabase.removeChannel(canal);
    };
  }, [conversacionId, enVivo, router]);

  const texto =
    estado === 'en_vivo'
      ? 'En vivo'
      : estado === 'respaldo'
        ? 'Se actualiza cada 15 s'
        : 'Conectando…';

  return (
    <span
      role="status"
      aria-live="polite"
      className="inline-flex min-h-8 items-center gap-2 rounded-chip border border-admin-line px-3 py-1.5 text-xs font-semibold text-text-muted"
    >
      <span
        aria-hidden="true"
        className={`h-2 w-2 rounded-full ${
          estado === 'en_vivo' ? 'bg-admin-success' : estado === 'respaldo' ? 'bg-admin-warning' : 'bg-text-muted'
        }`}
      />
      {texto}
    </span>
  );
}
