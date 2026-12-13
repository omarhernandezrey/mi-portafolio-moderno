/**
 * Clases del chat abierto. En todos los anchos la página queda detrás atenuada y desenfocada
 * (velo) y el lienzo del robot es transparente encima. Antes, en móvil y tablet, el lienzo
 * tapaba la página con un fondo sólido (12 dic 2026: Omar pidió el velo de escritorio en todas partes).
 */

/** Velo bajo el lienzo: apaga la página detrás del chat. */
export const CLASE_VELO = 'fixed inset-0 z-[9998] bg-secondary-bg/70 backdrop-blur-sm';

/** Lienzo a pantalla completa sobre el velo. Pulsar fuera de la tablet cierra (ver `clic`). */
export const CLASE_LIENZO_EXPANDIDO = 'fixed inset-0 z-[10000] !transform-none overflow-hidden bg-transparent';
