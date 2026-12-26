import React from 'react';
import AdminNav from '@/components/admin/AdminNav';
import type { AdminRole } from '@/lib/admin/roles';
import type { AvisosPanel } from '@/lib/admin/avisosPanel';

interface AdminFrameProps {
  role: AdminRole;
  email: string;
  /** Solo el laboratorio: el panel real nunca pinta avisos de ejemplo. */
  avisosDeEjemplo?: AvisosPanel;
  children: React.ReactNode;
}

/**
 * Armazón del panel: tema aislado (`.admin-shell`), salto al contenido,
 * navegación y lienzo. Vive aparte del layout de `/admin` para que el
 * laboratorio de desarrollo pinte exactamente el mismo armazón sin sesión.
 *
 * Las medidas van emparejadas con `AdminNav`: riel de 15rem (`w-60`),
 * barra superior de 3rem en escritorio y cabecera de 3.5rem en móvil.
 */
export default function AdminFrame({ role, email, avisosDeEjemplo, children }: AdminFrameProps) {
  return (
    <div className="admin-shell min-h-dvh overflow-x-hidden text-admin-ink">
      <a
        href="#admin-content"
        className="sr-only z-[100] rounded-field bg-primary px-4 py-2 text-sm font-bold text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Saltar al contenido
      </a>
      <AdminNav role={role} userEmail={email} avisosDeEjemplo={avisosDeEjemplo} />
      <div className="min-h-dvh pt-14 lg:pl-60 lg:pt-12">
        <main
          id="admin-content"
          className="mx-auto w-full max-w-[1600px] px-3 py-4 sm:px-5 sm:py-5 lg:px-6 lg:py-6 xl:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
