'use client';

import { useEffect, useRef, type MutableRefObject } from 'react';

/** Mantiene la última versión de un valor/callback sin reiniciar los efectos que lo usan. */
export function useLatest<T>(valor: T): MutableRefObject<T> {
  const ref = useRef(valor);
  useEffect(() => {
    ref.current = valor;
  });
  return ref;
}
