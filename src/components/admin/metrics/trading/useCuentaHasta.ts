'use client';

import { useEffect, useState } from 'react';

const salida = (t: number) => 1 - (1 - t) ** 3;

function movimientoReducido(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return true;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Cifra que cuenta de 0 al objetivo en ~1 s. El primer render (y el SSR)
 * devuelve el objetivo: sin JS, o con «reducir movimiento», la cifra real está
 * siempre a la vista; la cuenta solo se añade encima.
 */
export function useCuentaHasta(objetivo: number, duracionMs = 1000): number {
  const [valor, setValor] = useState(objetivo);

  useEffect(() => {
    if (!Number.isFinite(objetivo) || movimientoReducido()) {
      setValor(objetivo);
      return;
    }
    let cuadro = 0;
    const inicio = performance.now();
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / duracionMs);
      setValor(objetivo * salida(t));
      if (t < 1) cuadro = requestAnimationFrame(paso);
    };
    setValor(0);
    cuadro = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(cuadro);
  }, [objetivo, duracionMs]);

  return valor;
}
