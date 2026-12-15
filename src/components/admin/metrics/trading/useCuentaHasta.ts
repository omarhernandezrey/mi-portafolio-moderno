'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const salida = (t: number) => 1 - (1 - t) ** 3;

// En el servidor `useLayoutEffect` avisa; allí no hace falta (no hay pintura).
const useEfectoAntesDePintar = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function movimientoReducido(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Cifra que cuenta de 0 al objetivo en ~1 s, solo en el primer montaje. El
 * primer render (y el SSR) devuelve el objetivo: sin JS, o con «reducir
 * movimiento», la cifra real está siempre a la vista. El 0 inicial se fija
 * antes de pintar (layout effect), así que nunca llega a verse el salto
 * objetivo → 0 → objetivo. Después de contar, los cambios de objetivo se
 * muestran al instante.
 */
export function useCuentaHasta(objetivo: number, duracionMs = 1000): number {
  const [valor, setValor] = useState(objetivo);
  const terminado = useRef(false);

  useEfectoAntesDePintar(() => {
    if (terminado.current || !Number.isFinite(objetivo) || movimientoReducido()) {
      terminado.current = true;
      setValor(objetivo);
      return;
    }
    let cuadro = 0;
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracionMs);
      setValor(objetivo * salida(t));
      if (t < 1) cuadro = requestAnimationFrame(paso);
      else terminado.current = true;
    };
    setValor(0);
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo, duracionMs]);

  return valor;
}
