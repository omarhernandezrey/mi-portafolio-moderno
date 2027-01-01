/**
 * @jest-environment jsdom
 */

/**
 * El bloque de cifras de la portada («Proyectos / Experiencia / Respuesta»)
 * llamaba a la fuente única con `"es"` fijo y tenía los rótulos escritos a
 * mano: en /en se leía «6+ destacados en GitHub · Experiencia 3+ años».
 * Comprobado en producción el 1 ene 2027. Las cifras siguen saliendo de
 * `src/data/cifras.ts`; el idioma, del de la página.
 */
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import es from '@/locales/es/common.json';
import en from '@/locales/en/common.json';

const estado: { idioma: 'es' | 'en' } = { idioma: 'es' };
const DICCIONARIOS = { es, en } as const;

function resolver(clave: string): string {
  const valor = clave
    .split('.')
    .reduce<unknown>((nodo, parte) => (nodo && typeof nodo === 'object' ? (nodo as Record<string, unknown>)[parte] : undefined), DICCIONARIOS[estado.idioma]);
  return typeof valor === 'string' ? valor : clave;
}

jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: resolver, language: estado.idioma, isHydrated: true, isReady: true }),
}));
jest.mock('@/components/ParticlesComponent', () => ({ __esModule: true, default: () => null }));

import HeroSection from '@/components/sections/HeroSection';

function cifras(): string {
  const dl = screen.getByTestId('hero-cifras');
  return (dl.textContent ?? '').replace(/\s+/g, ' ').trim();
}

afterEach(cleanup);

describe('HeroSection · cifras en el idioma de la página', () => {
  it('en inglés: rótulos y valores en inglés, de la fuente única', () => {
    estado.idioma = 'en';
    render(<HeroSection />);
    const texto = cifras();
    expect(texto).toContain('6+ featured on GitHub');
    expect(texto).toContain('3+ years');
    expect(texto).toContain('< 24h');
    expect(texto).toMatch(/Projects/);
    expect(texto).toMatch(/Experience/);
    expect(texto).toMatch(/Response/);
    expect(texto).not.toMatch(/destacados|años|Experiencia|Proyectos|Respuesta/);
  });

  it('en español: se mantiene el texto de siempre', () => {
    estado.idioma = 'es';
    render(<HeroSection />);
    const texto = cifras();
    expect(texto).toContain('6+ destacados en GitHub');
    expect(texto).toContain('3+ años');
    expect(texto).toContain('< 24h');
    expect(texto).toMatch(/Proyectos.*Experiencia.*Respuesta/);
  });
});
