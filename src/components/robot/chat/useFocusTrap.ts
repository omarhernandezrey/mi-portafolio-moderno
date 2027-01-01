'use client';

import { useEffect, useRef, type RefObject } from 'react';

const FOCALIZABLES =
  'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Trampa de foco para un diálogo modal: Tab/Shift+Tab circulan dentro del contenedor,
 * y al desactivarse el foco vuelve al elemento que lo tenía al activarse (el que abrió el diálogo).
 * `inicial` (ref o función, para decidirlo al abrir) recibe el foco inicial. Se captura el opener ANTES de moverlo (por eso no se
 * usa `autoFocus`, que robaría el foco antes de poder recordarlo).
 * `pausado` suspende la trampa sin desactivarla (no mueve ni devuelve el foco): sirve cuando otro diálogo, p. ej. el
 * visor flotante, se abre encima y lleva su propia trampa.
 */
export function useFocusTrap(
  ref: RefObject<HTMLElement | null>,
  activo: boolean,
  inicial?: RefObject<HTMLElement | null> | (() => HTMLElement | null),
  pausado = false,
): void {
  const pausadoRef = useRef(pausado);
  useEffect(() => {
    pausadoRef.current = pausado;
  }, [pausado]);
  useEffect(() => {
    if (!activo) return;
    const contenedor = ref.current;
    if (!contenedor) return;
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const elegido = typeof inicial === 'function' ? inicial() : inicial?.current;
    (elegido ?? contenedor.querySelector<HTMLElement>(FOCALIZABLES))?.focus({ preventScroll: true });

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== 'Tab' || pausadoRef.current) return;
      const items = Array.from(contenedor.querySelectorAll<HTMLElement>(FOCALIZABLES));
      if (items.length === 0) {
        e.preventDefault();
        return;
      }
      const primero = items[0]!;
      const ultimo = items[items.length - 1]!;
      const actual = document.activeElement;
      if (e.shiftKey && (actual === primero || !contenedor.contains(actual))) {
        e.preventDefault();
        ultimo.focus();
      } else if (!e.shiftKey && (actual === ultimo || !contenedor.contains(actual))) {
        e.preventDefault();
        primero.focus();
      }
    };
    document.addEventListener('keydown', alTeclear);
    return () => {
      document.removeEventListener('keydown', alTeclear);
      if (previo && previo.isConnected) previo.focus();
    };
  }, [ref, activo, inicial]);
}
