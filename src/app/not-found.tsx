"use client";

import Link from "next/link";
import { Home, ArrowLeft } from "lucide-react";

const ENLACES_UTILES = [
  { href: "/#about", etiqueta: "Sobre Mí" },
  { href: "/#projects", etiqueta: "Proyectos" },
  { href: "/#skills", etiqueta: "Habilidades" },
  { href: "/#contact", etiqueta: "Contacto" },
] as const;

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] items-center bg-background text-text-main">
      <div className="site-wrap w-full py-32">
        <div className="max-w-2xl">
          <h1 className="site-kicker">404</h1>

          <h2 className="site-title mt-4">¡Oops! Página no encontrada</h2>
          <div className="site-prose mt-6">
            <p>La página que buscas no existe o fue movida.</p>
            <p>Pero no te preocupes, puedes volver al inicio y explorar mi portafolio.</p>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/" className="site-btn site-btn--primary">
              <Home className="h-4 w-4" aria-hidden />
              Volver al Inicio
            </Link>
            <button
              type="button"
              onClick={() => window.history.back()}
              className="site-btn site-btn--ghost"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Página Anterior
            </button>
          </div>

          <nav
            aria-label="Enlaces útiles"
            className="mt-12 border-t border-[color:var(--site-line)] pt-6"
          >
            <p className="text-sm text-[color:var(--site-ink-faint)]">Enlaces útiles:</p>
            <ul className="mt-2 flex flex-wrap gap-x-6">
              {ENLACES_UTILES.map((enlace) => (
                <li key={enlace.href}>
                  <Link href={enlace.href} className="site-link inline-flex min-h-11 items-center">
                    {enlace.etiqueta}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </div>
    </main>
  );
}
