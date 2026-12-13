/**
 * Avisos a Omar desde el bot de ventas.
 *
 * `AvisarOmar` es una interfaz inyectada. En la fase 4 la implementación real
 * solo deja una línea en el registro, sin datos personales (solo el id de la
 * conversación). En la fase 5 se conecta a `notifyTelegram` con el resumen de
 * la cotización y el enlace de WhatsApp.
 */

export type EventoAviso = 'contacto_guardado' | 'escalado' | 'cifra_bloqueada';

export interface DatosAviso {
  conversacionId: string;
}

export type AvisarOmar = (evento: EventoAviso, datos: DatosAviso) => void | Promise<void>;

export const avisarOmarConsola: AvisarOmar = (evento, { conversacionId }) => {
  console.info(`[bot] aviso a Omar: ${evento} (conversación ${conversacionId})`);
};
