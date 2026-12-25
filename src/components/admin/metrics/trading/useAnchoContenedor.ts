'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Ancho real del contenedor para dibujar el SVG en píxeles (el texto no se
 * encoge a 4 px en 375 px de pantalla). `inicial` es el valor de SSR y de los
 * entornos sin ResizeObserver.
 *
 * El tercer valor, `medido`, es falso en el HTML del servidor: allí el ancho
 * es una suposición, y pintar con ella enseña en un móvil una gráfica de
 * 640 px que salta al hidratar. Quien dibuja usa `CLASE_SIN_MEDIR` mientras
 * tanto: el hueco conserva su alto y no se ve nada a un ancho inventado.
 */
export function useAnchoContenedor<T extends HTMLElement>(
  inicial = 640,
): [RefObject<T | null>, number, boolean] {
  const ref = useRef<T | null>(null);
  const [ancho, setAncho] = useState(inicial);
  const [medido, setMedido] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') {
      setMedido(true);
      return;
    }
    const medir = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setAncho(w);
      setMedido(true);
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return [ref, ancho, medido];
}

/** Contenedor de una gráfica que aún no conoce su ancho: reserva el alto, no pinta. */
export const CLASE_SIN_MEDIR = 'invisible overflow-hidden';
