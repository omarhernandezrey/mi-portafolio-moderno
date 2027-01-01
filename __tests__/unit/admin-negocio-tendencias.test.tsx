/**
 * @jest-environment jsdom
 */

/**
 * Textos y direcciones de los chips de tendencia de `negocio/page.tsx`:
 * «sin urgentes» no es una subida, los deltas usan el formateador es-CO con
 * signo menos tipográfico, un delta 0 es neutro y «mes anterior en 0» no
 * afirma nada falso («Primer mes con datos»).
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

function lead(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'lead-1',
    name: 'Ada',
    email: 'ada@example.com',
    service_requested: 'Landing',
    status: 'new',
    created_at: '2026-11-05T00:00:00.000Z',
    paid_at: null,
    ...overrides,
  };
}

function leadsDelMes(mes: 'nov' | 'oct', total: number) {
  const dia = mes === 'nov' ? '2026-11-05' : '2026-10-05';
  return Array.from({ length: total }, (_, i) =>
    lead({ id: `${mes}-${i}`, created_at: `${dia}T00:00:00.000Z` })
  );
}

let leadsData: unknown[] = [];

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: (tabla: string) => {
      const builder = {
        select: () => builder,
        order: () => builder,
        neq: () => builder,
        eq: () => builder,
        gte: () => builder,
        lt: () => builder,
        then: (resolve: (v: { data: unknown[]; error: null }) => void) => {
          resolve({ data: tabla === 'leads' ? leadsData : [], error: null });
        },
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => 'assistant',
}));

jest.mock('@/lib/admin/permissions', () => ({
  canAccessAdminPath: () => true,
}));

import NegocioDashboardPage from '@/app/admin/(dashboard)/negocio/page';

const SOLO_DATE = ['hrtime', 'nextTick', 'performance', 'queueMicrotask', 'requestAnimationFrame', 'cancelAnimationFrame', 'requestIdleCallback', 'cancelIdleCallback', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] as const;

beforeEach(() => {
  jest.useFakeTimers({ now: new Date('2026-11-20T12:00:00.000Z'), doNotFake: [...SOLO_DATE] });
  leadsData = [];
});

afterEach(() => {
  jest.useRealTimers();
});

async function tarjeta(titulo: string): Promise<HTMLElement> {
  render(await NegocioDashboardPage());
  return screen.getAllByText(titulo).map((el) => el.closest('article')).find(Boolean) as HTMLElement;
}

function chip(t: HTMLElement): HTMLElement {
  return t.querySelector('span[data-direccion]') as HTMLElement;
}

describe('negocio/page.tsx — tendencias con texto honesto', () => {
  it('sin tickets urgentes: el chip es neutro, no «Sube»', async () => {
    const t = await tarjeta('Tickets abiertos');
    expect(chip(t).getAttribute('data-direccion')).toBe('igual');
    expect(chip(t).textContent).not.toContain('Sube');
  });

  it('delta negativo: signo menos tipográfico y formato es-CO', async () => {
    leadsData = [...leadsDelMes('nov', 0), ...leadsDelMes('oct', 5)];
    const t = await tarjeta('Leads del mes');
    expect(chip(t).getAttribute('data-direccion')).toBe('baja');
    expect(chip(t).textContent).toContain('−100 %');
  });

  it('delta con decimales usa coma y signo más', async () => {
    leadsData = [...leadsDelMes('nov', 9), ...leadsDelMes('oct', 8)]; // +12,5 %
    const t = await tarjeta('Leads del mes');
    expect(chip(t).getAttribute('data-direccion')).toBe('sube');
    expect(chip(t).textContent).toContain('+12,5 %');
  });

  it('delta 0: chip neutro con «0 %»', async () => {
    leadsData = [...leadsDelMes('nov', 5), ...leadsDelMes('oct', 5)];
    const t = await tarjeta('Leads del mes');
    expect(chip(t).getAttribute('data-direccion')).toBe('igual');
    expect(chip(t).textContent).toContain('0 %');
    expect(chip(t).textContent).not.toMatch(/[+−]0/);
  });

  it('mes anterior en 0: dice «Sin leads el mes anterior», nunca «Primer mes con datos»', async () => {
    leadsData = [...leadsDelMes('nov', 3)];
    const t = await tarjeta('Leads del mes');
    expect(chip(t).getAttribute('title')).toBe('Sin leads el mes anterior');
    expect(document.body.textContent).not.toContain('Primer mes con datos');
  });
});
