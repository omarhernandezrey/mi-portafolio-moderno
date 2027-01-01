/**
 * @jest-environment jsdom
 */

/**
 * React #418 en producción: el pie pintaba `new Date().getFullYear()` en la zona horaria de quien renderiza.
 * El servidor de Vercel va en UTC y el visitante en la suya: entre las 19:00 del 31 de diciembre y la
 * medianoche de Bogotá el servidor escribe el año nuevo y el navegador el viejo, y React regenera el árbol.
 *
 * La prueba reproduce exactamente eso: HTML del servidor en UTC e hidratación con la zona del visitante, al
 * mismo instante. Jest aísla `process.env` y cambiar TZ no llega al reloj de Node, así que la zona se emula en
 * los getters locales de `Date` con `Intl` (independiente de la zona de la máquina: vale igual en el CI).
 * El año mostrado es el de Bogotá (el sitio opera desde allí) en los dos lados.
 */
import React, { act } from 'react';
import { renderToString } from 'react-dom/server';
import { hydrateRoot } from 'react-dom/client';

jest.mock('@/i18n/navigation', () => ({
  Link: ({ href, children, ...resto }: { href: string; children?: React.ReactNode }) => (
    <a href={href} {...resto}>
      {children}
    </a>
  ),
  usePathname: () => '/',
}));
jest.mock('next-intl', () => ({ useLocale: () => 'es' }));
jest.mock('@/hooks/useTranslation', () => ({
  useTranslation: () => ({ t: (clave: string) => clave, language: 'es', isHydrated: true }),
}));
jest.mock('@/components/shared/ScrollReveal', () => ({
  __esModule: true,
  default: ({ children }: { children?: React.ReactNode }) => <div>{children}</div>,
}));
jest.mock('@/components/shared/NewsletterForm', () => ({ __esModule: true, default: () => <form /> }));

import Footer from '@/components/shared/Footer';

/** 21:39 del 31 dic en Bogotá = 02:39 del 1 ene en UTC. */
const NOCHEVIEJA = new Date('2027-01-01T02:39:00Z');
/** Los getters locales de calendario de `Date` pasan a responder como en `zona`. */
function conZona<T>(zona: string, fn: () => T): T {
  const parte = (d: Date, tipo: 'year' | 'month' | 'day'): number =>
    Number(new Intl.DateTimeFormat('en-US', { timeZone: zona, [tipo]: 'numeric' }).format(d));
  const espias = [
    jest.spyOn(Date.prototype, 'getFullYear').mockImplementation(function (this: Date) { return parte(this, 'year'); }),
    jest.spyOn(Date.prototype, 'getMonth').mockImplementation(function (this: Date) { return parte(this, 'month') - 1; }),
    jest.spyOn(Date.prototype, 'getDate').mockImplementation(function (this: Date) { return parte(this, 'day'); }),
  ];
  try {
    return fn();
  } finally {
    espias.forEach((e) => e.mockRestore());
  }
}

beforeEach(() => {
  jest.useFakeTimers({ now: NOCHEVIEJA, doNotFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate', 'queueMicrotask', 'nextTick', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'hrtime'] });
});
afterEach(() => {
  jest.useRealTimers();
  document.body.innerHTML = '';
});

test('la emulación separa servidor y visitante: a esa hora el año local sí difiere', () => {
  expect(conZona('UTC', () => new Date().getFullYear())).toBe(2027);
  expect(conZona('America/Bogota', () => new Date().getFullYear())).toBe(2026);
});

test.each(['America/Bogota', 'Asia/Tokyo', 'UTC'])('servidor en UTC e hidratación en %s: sin desajuste y año de Bogotá', (zonaVisitante) => {
  const html = conZona('UTC', () => renderToString(<Footer />));
  const contenedor = document.createElement('div');
  contenedor.innerHTML = html;
  document.body.appendChild(contenedor);
  expect(contenedor.textContent).toContain('© 2026');

  const recuperables: unknown[] = [];
  const consola = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  conZona(zonaVisitante, () => {
    act(() => {
      hydrateRoot(contenedor, <Footer />, { onRecoverableError: (e) => recuperables.push(e) });
    });
  });
  const errores = consola.mock.calls.map((c) => String(c[0]));
  consola.mockRestore();

  expect(recuperables).toEqual([]);
  expect(errores.filter((m) => /hydrat|did not match|didn't match/i.test(m))).toEqual([]);
  expect(contenedor.textContent).toContain('© 2026');
});
