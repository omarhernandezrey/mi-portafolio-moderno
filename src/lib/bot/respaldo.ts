/**
 * Textos fijos del bot. No los genera el modelo, así que ninguno lleva cifras.
 */

/** 9.12: la API falla, se acabó el saldo, se llegó al tope o el bot está apagado. */
export const TEXTO_RESPALDO =
  'En este momento no puedo responderle por aquí. Escríbale a Omar por WhatsApp y le contesta él.';

/** La revisión de cifras bloqueó la respuesta dos veces. */
export const TEXTO_CIFRA_BLOQUEADA = 'Para darle la cifra exacta, Omar le escribe por WhatsApp.';

/** 429: ritmo, conversación llena o demasiadas conversaciones desde la misma red. */
export const TEXTO_LIMITE_RITMO = 'Un momento: escriba un mensaje a la vez.';
export const TEXTO_LIMITE_CONVERSACION =
  'Esta conversación ya es muy larga. Escríbale a Omar por WhatsApp y le contesta él.';
export const TEXTO_LIMITE_IP = 'Hay demasiadas conversaciones desde esta conexión. Inténtelo de nuevo más tarde.';
