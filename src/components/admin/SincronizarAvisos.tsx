'use client';

import { useEffect } from 'react';
import { pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

/**
 * Pide a la campana que consulte ya, sin esperar al sondeo de 60 s.
 *
 * Abrir una conversación la marca como leída en el servidor; este componente se
 * monta cuando esa escritura ya ocurrió, y el `sello` cambia si llega un mensaje
 * nuevo del cliente. No pinta nada.
 */
export default function SincronizarAvisos({ sello }: { sello: string }) {
  useEffect(() => {
    pedirActualizarAvisos();
  }, [sello]);

  return null;
}
