'use client';

import { useEffect } from 'react';
import { useLatest } from './useLatest';

/** Constante de tiempo (s) del suavizado de la velocidad de scroll. */
const TAU_S = 0.08;
/** Por debajo de esta velocidad (px/s) se considera parado. */
const PARADO_PX_S = 5;
/** Tiempo sin desplazamiento (s) para dar el scroll por terminado. */
const QUIETO_S = 0.12;

/**
 * Velocidad de scroll vertical suavizada (px/s, positiva hacia abajo). El
 * listener es pasivo; el bucle rAF solo corre mientras hay movimiento y emite
 * 0 al parar.
 */
export function useScrollVelocity(onVelocidad: (pxPorSegundo: number) => void, activo = true): void {
  const cb = useLatest(onVelocidad);

  useEffect(() => {
    if (!activo) return;
    let raf = 0;
    // Última posición conocida: NO se reinicia en cada evento, o el primer
    // fotograma mediría 0 y el bucle se pararía antes de ver el movimiento.
    let y = window.scrollY;
    let t = performance.now();
    let v = 0;
    let quieto = 0;

    const bucle = (ahora: number) => {
      const dt = Math.min(Math.max((ahora - t) / 1000, 1e-3), 0.1);
      const bruta = (window.scrollY - y) / dt;
      y = window.scrollY;
      t = ahora;
      v += (bruta - v) * (1 - Math.exp(-dt / TAU_S));
      quieto = Math.abs(bruta) < PARADO_PX_S ? quieto + dt : 0;
      if (quieto >= QUIETO_S && Math.abs(v) < PARADO_PX_S * 20) {
        v = 0;
        quieto = 0;
        cb.current(0);
        raf = 0;
        return;
      }
      cb.current(v);
      raf = requestAnimationFrame(bucle);
    };
    const alScroll = () => {
      if (raf) return;
      // Supone que el primer desplazamiento ocurrió en el último fotograma.
      t = performance.now() - 1000 / 60;
      raf = requestAnimationFrame(bucle);
    };

    window.addEventListener('scroll', alScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', alScroll);
      if (raf) cancelAnimationFrame(raf);
      cb.current(0);
    };
  }, [activo, cb]);
}
