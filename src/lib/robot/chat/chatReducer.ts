import { leerTarjetas, type ClaveEstado, type Tarjeta } from '@/lib/bot/tarjetas';
import type { CodigoErrorChat, EstadoChat, MensajeChat } from './types';

export interface ChatState {
  mensajes: readonly MensajeChat[];
  estado: EstadoChat;
  error: CodigoErrorChat | null;
  /** Id del mensaje del asistente en curso (aún sin crear hasta el primer token). */
  idActual: string | null;
  /** Lo que el servidor dice que está haciendo (solo mientras el chat está ocupado). */
  actividad: ClaveEstado | null;
}

export type ChatAction =
  /** `error: 'limite'`: la conversación guardada terminó en el límite del servidor y así vuelve al recargar. */
  | { tipo: 'hidratar'; mensajes: readonly MensajeChat[]; error?: 'limite' }
  | { tipo: 'enviar'; texto: string; idUsuario: string; idAsistente: string }
  | { tipo: 'token'; texto: string }
  /** El servidor retiró el texto de este turno: se quita el mensaje en curso y el siguiente trozo lo vuelve a crear. */
  | { tipo: 'reiniciar' }
  | { tipo: 'actividad'; clave: ClaveEstado }
  | { tipo: 'tarjetas'; tarjetas: readonly Tarjeta[] }
  | { tipo: 'terminado' }
  | { tipo: 'error'; codigo: CodigoErrorChat }
  | { tipo: 'cancelar' }
  | { tipo: 'reintentar'; idAsistente: string }
  | { tipo: 'limpiar' };

export const chatInicial = (): ChatState => ({ mensajes: [], estado: 'inactivo', error: null, idActual: null, actividad: null });

const ocupado = (s: ChatState) => s.estado === 'pensando' || s.estado === 'respondiendo';

/** Marca el mensaje en curso con `estado` (si ya existe, tras el primer token). */
function cerrarActual(s: ChatState, estado: 'ok' | 'cancelado' | 'error'): readonly MensajeChat[] {
  return s.mensajes.map((m) => (m.id === s.idActual ? { ...m, estado } : m));
}

/** Reductor puro del chat. Las acciones imposibles en el estado actual se ignoran. */
export function chatReducer(s: ChatState, a: ChatAction): ChatState {
  switch (a.tipo) {
    case 'hidratar':
      // Solo sobre un chat vacío e inactivo: nunca pisa una conversación en curso.
      if (s.mensajes.length > 0 || s.estado !== 'inactivo') return s;
      return a.error === 'limite' ? { ...s, mensajes: a.mensajes, estado: 'error', error: 'limite' } : { ...s, mensajes: a.mensajes };

    case 'enviar':
      if (ocupado(s)) return s;
      return {
        mensajes: [...s.mensajes, { id: a.idUsuario, rol: 'usuario', texto: a.texto, estado: 'ok' }],
        estado: 'pensando',
        error: null,
        idActual: a.idAsistente,
        actividad: null,
      };

    case 'token': {
      if (!ocupado(s) || s.idActual === null || a.texto === '') return s;
      if (s.estado === 'pensando') {
        const nuevo: MensajeChat = { id: s.idActual, rol: 'asistente', texto: a.texto, estado: 'ok' };
        return { ...s, estado: 'respondiendo', mensajes: [...s.mensajes, nuevo] };
      }
      return { ...s, mensajes: s.mensajes.map((m) => (m.id === s.idActual ? { ...m, texto: m.texto + a.texto } : m)) };
    }

    case 'reiniciar':
      if (s.estado !== 'respondiendo' || s.idActual === null) return s;
      return { ...s, estado: 'pensando', mensajes: s.mensajes.filter((m) => m.id !== s.idActual) };

    case 'actividad':
      return ocupado(s) ? { ...s, actividad: a.clave } : s;

    case 'tarjetas': {
      // Se adjuntan al mensaje del asistente en curso; sin él (aún no llegó texto) no hay dónde ponerlas.
      if (s.estado !== 'respondiendo' || s.idActual === null || a.tarjetas.length === 0) return s;
      return {
        ...s,
        mensajes: s.mensajes.map((m) =>
          m.id === s.idActual ? { ...m, tarjetas: leerTarjetas([...(m.tarjetas ?? []), ...a.tarjetas]) } : m,
        ),
      };
    }

    case 'terminado':
      if (s.estado === 'respondiendo') return { ...s, estado: 'inactivo', idActual: null, actividad: null, mensajes: cerrarActual(s, 'ok') };
      // Terminó sin ningún token: respuesta vacía = error recuperable.
      if (s.estado === 'pensando') return { ...s, estado: 'error', error: 'vacio', idActual: null, actividad: null };
      return s;

    case 'error':
      if (!ocupado(s)) return s;
      return { ...s, estado: 'error', error: a.codigo, idActual: null, actividad: null, mensajes: cerrarActual(s, 'error') };

    case 'cancelar':
      if (!ocupado(s)) return s;
      return { ...s, estado: 'inactivo', error: null, idActual: null, actividad: null, mensajes: cerrarActual(s, 'cancelado') };

    case 'reintentar': {
      if (s.estado !== 'error') return s;
      // Descarta la respuesta fallida (parcial) y repite desde el último mensaje del usuario.
      const ultimo = s.mensajes[s.mensajes.length - 1];
      const base = ultimo && ultimo.rol === 'asistente' ? s.mensajes.slice(0, -1) : s.mensajes;
      if (base.length === 0 || base[base.length - 1]!.rol !== 'usuario') return s;
      return { mensajes: base, estado: 'pensando', error: null, idActual: a.idAsistente, actividad: null };
    }

    case 'limpiar':
      return chatInicial();

    default:
      return s;
  }
}

/** Último mensaje del usuario (el que se reintenta). */
export function ultimoDelUsuario(mensajes: readonly MensajeChat[]): MensajeChat | undefined {
  for (let i = mensajes.length - 1; i >= 0; i--) if (mensajes[i]!.rol === 'usuario') return mensajes[i];
  return undefined;
}
