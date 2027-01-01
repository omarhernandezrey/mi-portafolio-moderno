import type { MensajeChat } from './types';

/** Margen (px) sobre el mensaje anclado: el relleno superior del historial (`py-1`). */
export const MARGEN_ANCLA = 4;

/** Qué hace el historial tras un cambio de la conversación. */
export type Desplazamiento = { tipo: 'inicio' } | { tipo: 'final' } | { tipo: 'mensaje'; id: string } | { tipo: 'quieto' };

/**
 * Sin conversación, el saludo se lee desde arriba. Tras un mensaje del visitante, al final: se ven su
 * pregunta y el «Pensando…». Una respuesta nueva se ancla UNA vez por su inicio y luego no se mueve: ni los
 * tokens ni las tarjetas la empujan, y el visitante la lee desde el primer renglón.
 */
export function decidirDesplazamiento(mensajes: readonly Pick<MensajeChat, 'id' | 'rol'>[], anclado: string | null): Desplazamiento {
  const ultimo = mensajes[mensajes.length - 1];
  if (!ultimo) return { tipo: 'inicio' };
  if (ultimo.rol !== 'asistente') return { tipo: 'final' };
  return ultimo.id === anclado ? { tipo: 'quieto' } : { tipo: 'mensaje', id: ultimo.id };
}

/** `scrollTop` que deja `inicio` (px desde el borde del historial) arriba, dentro de lo desplazable. */
export function posicionAncla(inicio: number, alturaTotal: number, alturaVisible: number, margen = MARGEN_ANCLA): number {
  return Math.max(0, Math.min(inicio - margen, alturaTotal - alturaVisible));
}
