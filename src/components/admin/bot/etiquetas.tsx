/**
 * Etiquetas de la bandeja del bot. El estado lleva tono de estado y siempre
 * texto; la temperatura no es buena ni mala, así que va sin color de estado.
 */
import type { EstadoConversacion, Temperatura } from '@/lib/bot/estado';
import { NOMBRE_TEMPERATURA } from '@/lib/bot/resumen';

export const NOMBRE_ESTADO: Readonly<Record<EstadoConversacion, string>> = {
  open: 'Abierta',
  with_contact: 'Con datos',
  escalated: 'Pasada a usted',
  closed: 'Cerrada',
};

const TONO_ESTADO: Readonly<Record<EstadoConversacion, string>> = {
  open: 'border-admin-info/25 bg-admin-info/10 text-admin-info',
  with_contact: 'border-admin-success/25 bg-admin-success/10 text-admin-success',
  escalated: 'border-admin-warning/25 bg-admin-warning/10 text-admin-warning',
  closed: 'border-admin-line bg-admin-raised/50 text-text-muted',
};

const BASE = 'inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-1 text-2xs font-bold';

export function EtiquetaEstado({ estado }: { estado: EstadoConversacion }) {
  return <span className={`${BASE} ${TONO_ESTADO[estado] ?? TONO_ESTADO.closed}`}>{NOMBRE_ESTADO[estado] ?? estado}</span>;
}

/** «fría» → «Fría»: `NOMBRE_TEMPERATURA` va en minúscula para usarse dentro de una frase. */
export function nombreTemperatura(t: Temperatura): string {
  const n = NOMBRE_TEMPERATURA[t] ?? t;
  return n.charAt(0).toUpperCase() + n.slice(1);
}

export function EtiquetaTemperatura({ temperatura }: { temperatura: Temperatura }) {
  return (
    <span className={`${BASE} border-admin-line text-admin-ink`}>
      {nombreTemperatura(temperatura)}
    </span>
  );
}

export function EtiquetaNoLeida() {
  return <span className={`${BASE} border-primary/30 bg-primary/10 text-primary`}>Sin leer</span>;
}

/** Fecha y hora en Bogotá, corta: «13 dic., 4:05 p. m.». */
export function fechaHora(valor: string | null): string {
  if (!valor) return 'Sin fecha';
  return new Date(valor).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}
