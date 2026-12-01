'use client';

import { useEffect } from 'react';
import { useLatest } from './useLatest';

/**
 * Observa qué sección (por id) domina el viewport, medida en píxeles visibles.
 * Solo observa ids existentes; si aparecen más tarde (carga diferida) un
 * MutationObserver los engancha. Emite solo al cambiar de sección.
 */
export function useNavigationObserver(
  ids: readonly string[],
  onSeccion: (id: string) => void,
  activo = true,
): void {
  const cb = useLatest(onSeccion);
  const clave = ids.join('|');

  useEffect(() => {
    if (!activo || typeof IntersectionObserver === 'undefined') return;
    const lista = clave ? clave.split('|') : [];
    const visibles = new Map<string, number>();
    const observados = new Map<string, Element>();
    let actual: string | null = null;

    const io = new IntersectionObserver(
      (entradas) => {
        for (const e of entradas) {
          const id = (e.target as HTMLElement).id;
          visibles.set(id, e.isIntersecting ? e.intersectionRect.height : 0);
        }
        let mejor: string | null = null;
        let mejorPx = 0;
        for (const [id, px] of visibles) {
          // Un nodo desmontado del DOM ya no cuenta como sección dominante.
          const nodo = observados.get(id);
          if (!nodo?.isConnected) {
            if (nodo) io.unobserve(nodo);
            visibles.delete(id);
            observados.delete(id);
            continue;
          }
          if (px > mejorPx) {
            mejor = id;
            mejorPx = px;
          }
        }
        if (mejor && mejor !== actual) {
          actual = mejor;
          cb.current(mejor);
        }
      },
      { threshold: [0, 0.1, 0.25, 0.5, 0.75, 1] },
    );

    const enganchar = () => {
      for (const id of lista) {
        if (observados.has(id)) continue;
        const el = document.getElementById(id);
        if (el) {
          observados.set(id, el);
          io.observe(el);
        }
      }
      return observados.size === lista.length;
    };

    let mo: MutationObserver | null = null;
    let rafPendiente = 0;
    if (!enganchar()) {
      // Como mucho un recálculo por fotograma, aunque el DOM mute en ráfagas.
      mo = new MutationObserver(() => {
        if (rafPendiente) return;
        rafPendiente = requestAnimationFrame(() => {
          rafPendiente = 0;
          if (enganchar()) {
            mo?.disconnect();
            mo = null;
          }
        });
      });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    return () => {
      io.disconnect();
      mo?.disconnect();
      if (rafPendiente) cancelAnimationFrame(rafPendiente);
    };
  }, [clave, activo, cb]);
}
