/** Tipos del chat del robot. Sin React: lógica pura y testeable. */
import type { EventoBot, Tarjeta } from '@/lib/bot/tarjetas';

export type RolChat = 'usuario' | 'asistente';
export type EstadoMensaje = 'ok' | 'cancelado' | 'error';

export interface MensajeChat {
  id: string;
  rol: RolChat;
  texto: string;
  estado: EstadoMensaje;
  /** Tarjetas que acompañan la respuesta del asistente (proyectos, cotizaciones). */
  tarjetas?: readonly Tarjeta[];
}

/** Lo único que ve el transporte de cada mensaje previo. */
export interface MensajeTransporte {
  rol: RolChat;
  texto: string;
}

export interface OpcionesEnvio {
  signal: AbortSignal;
}

/**
 * Transporte inyectable pensado para streaming: devuelve los trozos de la
 * respuesta a medida que llegan. Debe respetar `signal` (cancelación y timeout).
 * Una cadena es un trozo de texto; un `EventoBot` es un aviso de estado, las tarjetas o el fin.
 */
export interface ChatTransport {
  /** `true` en transportes de desarrollo (sin conexión real): la UI lo etiqueta. */
  readonly desarrollo?: boolean;
  enviar(historial: readonly MensajeTransporte[], opciones: OpcionesEnvio): AsyncIterable<string | EventoBot>;
  /** Empieza una conversación nueva en el servidor (al borrar el historial). El eco no hace nada. */
  reiniciarSesion?(): void;
}

export type EstadoChat = 'inactivo' | 'pensando' | 'respondiendo' | 'error';

/** Códigos de error (la UI los traduce; nunca se muestra el mensaje crudo del transporte). */
/** `ritmo`: un 429 pasajero (se reintenta); `limite`: uno definitivo (la salida es WhatsApp). */
export type CodigoErrorChat = 'red' | 'servidor' | 'limite' | 'ritmo' | 'timeout' | 'vacio';
