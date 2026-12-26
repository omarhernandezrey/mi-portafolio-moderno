'use client';

import { useEffect, useRef, useState } from 'react';
import { adminFetch } from '@/lib/admin/client-fetch';
import { EVENTO_ACTUALIZAR_AVISOS } from '@/lib/admin/avisosActualizar';
import {
  avisosNuevos,
  esAvisosPanel,
  textoAvisoEmergente,
  type AvisosPanel,
} from '@/lib/admin/avisosPanel';
import { useAdminToast } from '@/hooks/useAdminToast';

export const RUTA_AVISOS = '/api/admin/notifications';
export const INTERVALO_AVISOS_MS = 60_000;

export interface EstadoAvisosPanel {
  avisos: AvisosPanel | null;
  /** Falló el último intento; `avisos` conserva lo último bueno. */
  fallo: boolean;
}

interface OpcionesAvisosPanel {
  /** Ruta actual: cada cambio de página reconsulta. Llega por parámetro para no depender del router. */
  ruta: string;
  /** Avisos de ejemplo (laboratorio): no se consulta, no se escucha, no se avisa. */
  avisosFijos?: AvisosPanel;
}

export function useAvisosPanel({ ruta, avisosFijos }: OpcionesAvisosPanel): EstadoAvisosPanel {
  const [estado, setEstado] = useState<EstadoAvisosPanel>({ avisos: null, fallo: false });
  const toast = useAdminToast();
  const toastInfo = useRef(toast.info);
  const previo = useRef<AvisosPanel | null>(null);
  const fijos = avisosFijos !== undefined;

  // «Última referencia»: así el efecto principal no depende de `toast` y un
  // `useAdminToast` inestable no provocaría una consulta por cada render.
  useEffect(() => {
    toastInfo.current = toast.info;
  }, [toast.info]);

  useEffect(() => {
    if (fijos) return;

    let controlador: AbortController | null = null;

    const consultar = async () => {
      // Cada consulta cancela la anterior: una respuesta vieja nunca pisa a una nueva.
      controlador?.abort();
      const actual = new AbortController();
      controlador = actual;
      const { signal } = actual;
      try {
        // Un sondeo de fondo no debe sacar al usuario de la página si caduca la sesión.
        const cuerpo = await adminFetch<unknown>(RUTA_AVISOS, {
          redirectOnUnauthorized: false,
          signal,
        });
        if (signal.aborted) return;
        if (!esAvisosPanel(cuerpo)) {
          setEstado((e) => ({ ...e, fallo: true }));
          return;
        }
        const texto = textoAvisoEmergente(avisosNuevos(previo.current, cuerpo));
        previo.current = cuerpo;
        setEstado({ avisos: cuerpo, fallo: false });
        if (texto) toastInfo.current(texto);
      } catch {
        if (signal.aborted) return;
        setEstado((e) => ({ ...e, fallo: true }));
      }
    };

    const siVisible = () => {
      if (document.visibilityState === 'visible') void consultar();
    };

    void consultar();
    const intervalo = setInterval(siVisible, INTERVALO_AVISOS_MS);
    document.addEventListener('visibilitychange', siVisible);
    window.addEventListener(EVENTO_ACTUALIZAR_AVISOS, siVisible);

    return () => {
      controlador?.abort();
      clearInterval(intervalo);
      document.removeEventListener('visibilitychange', siVisible);
      window.removeEventListener(EVENTO_ACTUALIZAR_AVISOS, siVisible);
    };
  }, [ruta, fijos]);

  return fijos ? { avisos: avisosFijos, fallo: false } : estado;
}
