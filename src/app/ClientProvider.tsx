"use client";

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import { I18nProvider } from '@/contexts/I18nContext';
import { ToastProvider } from '@/components/ui/Toast';
import { NotyfProvider } from '@/components/ui/NotyfProvider';
import DomErrorGuard from '@/components/shared/DomErrorGuard';
import dynamic from 'next/dynamic';

// Robot acompañante (abre el chat; WhatsApp va dentro de su tablet). Sin WebGL o si el modelo
// falla, el cargador pone el botón flotante de WhatsApp. Carga diferida y fuera del panel.
const CompanionLoader = dynamic(
  () => import('@/components/robot/companion/CompanionLoader'),
  { ssr: false, loading: () => null },
);

interface ClientProviderProps {
  children: React.ReactNode;
}

export default function ClientProvider({ children }: ClientProviderProps) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith('/admin') ?? false;
  const [isMobile, setIsMobile] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(max-width: 768px)').matches;
  });

  useEffect(() => {
    const mql = window.matchMedia('(max-width: 768px)');
    const update = () => setIsMobile(mql.matches);
    update();
    mql.addEventListener('change', update);
    return () => mql.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    // SOLUCIÓN: Forzar scroll funcional (ejecutar después de la hidratación)
    const forceScrollEnabled = () => {
      // Usar requestAnimationFrame para evitar problemas de hidratación
      requestAnimationFrame(() => {
        const htmlEl = document.documentElement;
        const bodyEl = document.body;
        
        // Solo aplicar si no ya están configurados
        if (htmlEl.style.overflow !== 'scroll') {
          htmlEl.style.overflow = 'visible';
          htmlEl.style.overflowY = 'scroll';
          htmlEl.style.overflowX = 'hidden';
        }
        
        if (bodyEl.style.overflow !== 'auto') {
          bodyEl.style.overflow = 'visible';
          bodyEl.style.overflowY = 'auto';
          bodyEl.style.overflowX = 'hidden';
          bodyEl.style.height = 'auto';
        }
      });
    };
    
    // Ejecutar después de la hidratación completa
    setTimeout(forceScrollEnabled, 0);
    setTimeout(forceScrollEnabled, 100);
    
    return () => {
      // Cleanup si es necesario
    };
  }, []);

  return (
    <I18nProvider>
      <ToastProvider>
        <NotyfProvider>
          <MotionConfig reducedMotion={isMobile ? 'always' : 'never'}>
            <DomErrorGuard />
            {children}
            {!isAdminRoute && <CompanionLoader />}
          </MotionConfig>
        </NotyfProvider>
      </ToastProvider>
    </I18nProvider>
  );
}
