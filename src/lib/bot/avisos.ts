/**
 * Avisos a Omar (9.10): uno por EVENTO, nunca uno por mensaje.
 *  - `conversacion_nueva`: con el primer mensaje y quién respondió (bot o respaldo).
 *  - `contacto_guardado`: resumen, cotización y enlace de WhatsApp al cliente.
 *  - `escalado`: con el motivo.
 *  - `gasto_70` / `gasto_90`: el gasto de la API cruzó ese porcentaje del tope.
 *  - `cifra_bloqueada`: el bot intentó dos veces una cifra no permitida.
 *
 * La implementación real (Telegram) vive en `avisosTelegram.ts`; aquí solo el
 * contrato, para que las herramientas y el turno no dependan de la red.
 */
export type EventoAviso =
  | 'conversacion_nueva'
  | 'contacto_guardado'
  | 'escalado'
  | 'cifra_bloqueada'
  | 'gasto_70'
  | 'gasto_90';

/** Por qué respondió el texto fijo en vez del bot. */
export type MotivoRespaldoAviso = 'apagado' | 'tope';

export interface GastoAviso {
  periodo: 'dia' | 'mes';
  usd: number;
  topeUsd: number;
}

export interface DatosAviso {
  conversacionId: string;
  /** `conversacion_nueva`: el primer mensaje del visitante (texto no confiable). */
  primerMensaje?: string;
  /** `conversacion_nueva`: presente si respondió el respaldo. */
  respaldo?: MotivoRespaldoAviso;
  /** `escalado`: el motivo que dio el modelo (texto no confiable). */
  motivo?: string;
  /** `gasto_70` / `gasto_90`. */
  gasto?: GastoAviso;
}

export type AvisarOmar = (evento: EventoAviso, datos: DatosAviso) => void | Promise<void>;

/** Dónde corre el servidor: fuera de producción los avisos llevan una marca para no confundirlos con reales. */
export type EntornoAviso = 'produccion' | 'vista-previa' | 'desarrollo';

/** Avisos que siguen saliendo en una conversación de prueba: el gasto es dinero real, la abra quien la abra. */
const AVISOS_DE_GASTO: ReadonlySet<EventoAviso> = new Set<EventoAviso>(['gasto_70', 'gasto_90']);

/**
 * Filtro para las conversaciones de prueba (las abre Omar con su sesión del panel): calla los avisos de
 * conversación nueva, contacto, escalado y cifra, y deja pasar los de gasto.
 */
export function soloAvisosDeGasto(avisar: AvisarOmar): AvisarOmar {
  return (evento, datos) => (AVISOS_DE_GASTO.has(evento) ? avisar(evento, datos) : undefined);
}

/**
 * Une varios canales de aviso (Telegram, correo…). Cada canal va aislado: si uno lanza (incluso de forma
 * síncrona) o rechaza su promesa, los demás se llaman igual y el fallo solo se registra, sin datos personales.
 */
export function combinarAvisos(...canales: AvisarOmar[]): AvisarOmar {
  return async (evento, datos) => {
    await Promise.all(
      canales.map(async (canal) => {
        try {
          await canal(evento, datos);
        } catch (error) {
          console.error(`[bot] canal de aviso ${evento} falló: ${error instanceof Error ? error.name : 'error'}`);
        }
      }),
    );
  };
}

/** Respaldo sin red: solo registra el evento, sin datos personales. */
export const avisarOmarConsola: AvisarOmar = (evento, { conversacionId }) => {
  console.info(`[bot] aviso a Omar: ${evento} (conversación ${conversacionId})`);
};
