/** Tipos del chat del robot. Sin React: lógica pura y testeable. */

export type RolChat = 'usuario' | 'asistente';
export type EstadoMensaje = 'ok' | 'cancelado' | 'error';

export interface MensajeChat {
  id: string;
  rol: RolChat;
  texto: string;
  estado: EstadoMensaje;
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
 */
export interface ChatTransport {
  /** `true` en transportes de desarrollo (sin conexión real): la UI lo etiqueta. */
  readonly desarrollo?: boolean;
  enviar(historial: readonly MensajeTransporte[], opciones: OpcionesEnvio): AsyncIterable<string>;
  /** Empieza una conversación nueva en el servidor (al borrar el historial). El eco no hace nada. */
  reiniciarSesion?(): void;
}

export type EstadoChat = 'inactivo' | 'pensando' | 'respondiendo' | 'error';

/** Códigos de error (la UI los traduce; nunca se muestra el mensaje crudo del transporte). */
export type CodigoErrorChat = 'red' | 'timeout' | 'vacio';
