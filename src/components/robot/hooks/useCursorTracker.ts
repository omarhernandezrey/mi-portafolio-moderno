'use client';

import { useEffect, type RefObject } from 'react';
import { normalizarCursor } from '@/lib/robot/gazeController';
import { useLatest } from './useLatest';

export interface CursorTrackerHandlers {
  /** Objetivo normalizado -1..1 relativo al centro del robot (x + derecha, y + abajo). */
  onObjetivo: (x: number, y: number) => void;
  /** Táctil o cursor fuera de la ventana: objetivo a 0. */
  onLimpiar: () => void;
}

/**
 * Sigue el cursor en `window` (pointermove) y lo normaliza respecto al centro
 * del elemento del robot. Un evento por fotograma (rAF); el táctil limpia el objetivo.
 */
export function useCursorTracker(
  elementoRef: RefObject<HTMLElement | null>,
  handlers: CursorTrackerHandlers,
  activo = true,
): void {
  const h = useLatest(handlers);

  useEffect(() => {
    if (!activo) return;
    let raf = 0;
    let ultimo: { x: number; y: number } | null = null;

    const emitir = () => {
      raf = 0;
      const el = elementoRef.current;
      if (!ultimo || !el) return;
      const r = el.getBoundingClientRect();
      const { x, y } = normalizarCursor(
        ultimo.x,
        ultimo.y,
        { x: r.left + r.width / 2, y: r.top + r.height / 2 },
        { ancho: window.innerWidth, alto: window.innerHeight },
      );
      h.current.onObjetivo(x, y);
    };
    const alMover = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        ultimo = null;
        h.current.onLimpiar();
        return;
      }
      ultimo = { x: e.clientX, y: e.clientY };
      if (!raf) raf = requestAnimationFrame(emitir);
    };
    const alSalir = () => {
      ultimo = null;
      h.current.onLimpiar();
    };

    window.addEventListener('pointermove', alMover, { passive: true });
    document.documentElement.addEventListener('pointerleave', alSalir);
    return () => {
      window.removeEventListener('pointermove', alMover);
      document.documentElement.removeEventListener('pointerleave', alSalir);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [elementoRef, activo, h]);
}
