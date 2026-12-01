'use client';

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { esRutaAdmin, rutaSinCompanero } from '@/lib/robot/companion/rutas';
import { detectarWebGL } from '@/lib/robot/webgl';

// three.js y el modelo solo se descargan si hay WebGL y el navegador está libre.
const RobotCompanion = dynamic(() => import('./RobotCompanion'), { ssr: false, loading: () => null });
const WhatsAppFloatingButton = dynamic(() => import('@/components/whatsapp/WhatsAppFloatingButton'), {
  ssr: false,
  loading: () => null,
});

type Modo = 'espera' | 'robot' | 'respaldo';

/** Espera a que el navegador esté libre (sin requestIdleCallback: un respiro corto). */
function alEstarLibre(fn: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const id = window.requestIdleCallback(fn, { timeout: 2500 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(fn, 1200);
  return () => window.clearTimeout(id);
}

/**
 * Monta el robot acompañante en todas las rutas salvo el panel y el banco de pruebas.
 * Sin WebGL, o si el modelo falla, deja el botón flotante de WhatsApp de siempre.
 */
export default function CompanionLoader() {
  const pathname = usePathname();
  const [modo, setModo] = useState<Modo>('espera');

  useEffect(() => alEstarLibre(() => setModo(detectarWebGL() ? 'robot' : 'respaldo')), []);

  if (esRutaAdmin(pathname)) return null;
  if (modo === 'respaldo') return <WhatsAppFloatingButton />;
  if (modo === 'robot' && !rutaSinCompanero(pathname)) return <RobotCompanion onFallo={() => setModo('respaldo')} />;
  return null;
}
