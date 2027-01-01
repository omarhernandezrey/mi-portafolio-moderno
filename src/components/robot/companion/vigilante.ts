/** Cada cuánto (ms) vuelve a comprobar en reposo que el robot no tapa nada. */
export const INTERVALO_VIGILIA = 1000;

export interface OpcionesVigilia {
  /** ¿Está posado, sin tablet y sin vuelo pendiente? */
  quieto: () => boolean;
  /** Vuelve a medir y, si su sitio ya no está libre, se aparta (`recolocar`). */
  comprobar: () => void;
  intervalo?: number;
}

/**
 * Vigilia en reposo (falla 8): el contenido también se mueve sin scroll ni resize —las secciones con
 * `.scroll-reveal` suben 24 px durante 0,6 s y `StatCounter` hace crecer sus cifras durante 1,4 s—, así que el
 * sitio elegido al parar el scroll puede quedar encima de texto, sobre todo con el hilo principal cargado.
 * Cada `intervalo` ms, con el robot quieto y la pestaña visible, se vuelve a comprobar. Devuelve cómo pararla.
 */
export function vigilarReposo({ quieto, comprobar, intervalo = INTERVALO_VIGILIA }: OpcionesVigilia): () => void {
  const id = window.setInterval(() => {
    if (document.hidden || !quieto()) return;
    comprobar();
  }, intervalo);
  return () => window.clearInterval(id);
}
