'use client';

/**
 * Interruptor del bot de ventas (9.11, criterio #9 de 9.15). Efecto inmediato:
 * apagado, el visitante recibe el texto fijo y Omar responde por WhatsApp.
 * Solo `owner` lo cambia; el resto ve el estado sin control.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Switch } from '@/components/admin/ui';
import { useAdminToast } from '@/hooks/useAdminToast';
import { adminFetch } from '@/lib/admin/client-fetch';

interface InterruptorBotProps {
  encendido: boolean;
  /** `BOT_VENTAS_ENABLED`: si es false, el bot no responde aunque el interruptor esté encendido. */
  entornoEncendido: boolean;
  puedeCambiar: boolean;
}

export default function InterruptorBot({ encendido, entornoEncendido, puedeCambiar }: InterruptorBotProps) {
  const [valor, setValor] = useState(encendido);
  const [guardando, setGuardando] = useState(false);
  const router = useRouter();
  const toast = useAdminToast();

  async function cambiar(siguiente: boolean) {
    const anterior = valor;
    setValor(siguiente);
    setGuardando(true);
    try {
      await adminFetch('/api/admin/bot/ajustes', {
        method: 'PATCH',
        body: JSON.stringify({ enabled: siguiente }),
      });
      toast.success(siguiente ? 'Bot encendido' : 'Bot apagado: los visitantes reciben el texto fijo');
      router.refresh();
    } catch (error) {
      setValor(anterior);
      toast.error(error instanceof Error ? error.message : 'No se pudo cambiar el interruptor');
    } finally {
      setGuardando(false);
    }
  }

  const responde = valor && entornoEncendido;
  const pista = !entornoEncendido
    ? 'La variable BOT_VENTAS_ENABLED está apagada en este entorno: el bot no responde aunque lo encienda aquí.'
    : responde
      ? 'El bot responde a los visitantes.'
      : 'Los visitantes reciben el texto fijo con su WhatsApp.';

  return (
    <div className="rounded-card border border-admin-line bg-card-bg p-4 shadow-e3">
      <Switch
        checked={valor}
        onChange={(v) => void cambiar(v)}
        disabled={!puedeCambiar || guardando}
        label={valor ? 'Bot encendido' : 'Bot apagado'}
        hint={puedeCambiar ? pista : `${pista} Solo el propietario puede cambiarlo.`}
      />
    </div>
  );
}
