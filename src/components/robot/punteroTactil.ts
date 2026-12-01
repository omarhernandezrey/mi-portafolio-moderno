'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';

/**
 * La pantalla del chat se reduce al 80 % (densidad de escritorio) solo con ratón. En una pantalla
 * táctil de ≥1024 px (tablet en horizontal) va 1:1 para que los controles midan 44 px.
 */
export function densidadDeEscritorio(escritorio: boolean, tactil: boolean): boolean {
  return escritorio && !tactil;
}

/**
 * `true` si el puntero principal es táctil (`pointer: coarse`). Devuelve una ref para leerla en
 * `useFrame` sin re-render; sigue los cambios (tablet a la que se conecta teclado y ratón).
 */
export function usePunteroTactil(): MutableRefObject<boolean> {
  const tactil = useRef(false);
  useEffect(() => {
    const mq = window.matchMedia('(pointer: coarse)');
    tactil.current = mq.matches;
    const alCambiar = () => {
      tactil.current = mq.matches;
    };
    mq.addEventListener('change', alCambiar);
    return () => mq.removeEventListener('change', alCambiar);
  }, []);
  return tactil;
}
