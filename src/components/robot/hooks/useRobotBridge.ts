'use client';

import { useEffect, type RefObject } from 'react';
import type { RobotApi } from '../RobotModel';
import { useCursorTracker } from './useCursorTracker';
import { useNavigationObserver } from './useNavigationObserver';
import { useReducedMotion } from './useReducedMotion';
import { useScrollVelocity } from './useScrollVelocity';

export interface RobotBridgeOptions {
  /** Elemento que contiene el robot (centro de referencia de la mirada). */
  elementoRef: RefObject<HTMLElement | null>;
  /** Ids de las secciones de la página a observar. */
  seccionIds: readonly string[];
  /** Fuerza el valor de "reducir movimiento" (lab); si no, se usa el del sistema. */
  reducirForzado?: boolean;
}

/**
 * Conecta señales reales del navegador (preferencia de movimiento, cursor,
 * scroll y sección visible) con el robot. No guarda estado propio: todo va a
 * la API, y la máquina decide.
 */
export function useRobotBridge(api: RobotApi | null, opciones: RobotBridgeOptions): void {
  const { elementoRef, seccionIds, reducirForzado } = opciones;
  const delSistema = useReducedMotion();
  const reducir = reducirForzado ?? delSistema;
  const activo = api !== null;

  useEffect(() => {
    if (!api) return;
    // La mirada y el movimiento los activa/desactiva solo el director (reducir, secuencia o chat):
    // tocarlos aquí los reactivaría con el chat abierto.
    api.dispatch({ tipo: 'REDUCIR_MOVIMIENTO', activo: reducir });
  }, [api, reducir]);

  useCursorTracker(
    elementoRef,
    {
      onObjetivo: (x, y) => api?.gaze.setTarget(x, y),
      onLimpiar: () => api?.gaze.clearTarget(),
    },
    activo && !reducir,
  );
  useScrollVelocity((v) => api?.movement.setVelocidad(v), activo && !reducir);
  useNavigationObserver(seccionIds, (id) => api?.dispatch({ tipo: 'SECCION', id }), activo);
}
