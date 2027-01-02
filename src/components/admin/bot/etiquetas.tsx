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
  closed: 'border-admin-line bg-admin-raised text-text-muted',
};

const BASE = 'inline-flex items-center whitespace-nowrap rounded-chip border px-2 py-1 text-2xs font-semibold';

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

/** La abrió Omar con su sesión del panel: neutra (no es buena ni mala) y con borde discontinuo para no leerse como estado. */
export function EtiquetaPrueba() {
  return (
    <span
      className={`${BASE} border-dashed border-admin-line bg-admin-raised text-text-muted`}
      title="La abrió usted con su sesión: no cuenta en los indicadores"
    >
      Prueba
    </span>
  );
}

// Vive en un módulo puro para que la campana (presente en todo el panel) no cargue los datos de precios de este archivo.
export { fechaHora } from '@/lib/admin/fechaHora';
