'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

/**
 * Ancho real del contenedor para dibujar el SVG en píxeles (el texto no se
 * encoge a 4 px en 375 px de pantalla). `inicial` es el valor de SSR y de los
 * entornos sin ResizeObserver.
 */
export function useAnchoContenedor<T extends HTMLElement>(inicial = 640): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [ancho, setAncho] = useState(inicial);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const medir = () => {
      const w = Math.round(el.getBoundingClientRect().width);
      if (w > 0) setAncho(w);
    };
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  return [ref, ancho];
}
