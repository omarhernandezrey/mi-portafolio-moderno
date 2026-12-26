/**
 * Pedirle a la campana de avisos que consulte ya, sin esperar al sondeo.
 *
 * Vive aparte del hook para que quien solo dispara el evento (acciones de
 * leads, bandeja) no arrastre el hook ni sus dependencias.
 */
export const EVENTO_ACTUALIZAR_AVISOS = 'admin:avisos-actualizar';

/** Sin `window` (servidor) no hace nada. */
export function pedirActualizarAvisos(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
}
