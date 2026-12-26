/**
 * @jest-environment jsdom
 */

/**
 * El resumen de negocio lee `leads` para contar, listar recientes y graficar:
 * un `viewer` no debe recibir los leads del robot en esa lectura.
 */
import '@testing-library/jest-dom';
import React from 'react';

let rolActual: string | null = 'viewer';
let orPorTabla: Record<string, string[]> = {};

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: (tabla: string) => {
      const builder: Record<string, unknown> = {
        select: () => builder,
        order: () => builder,
        neq: () => builder,
        eq: () => builder,
        gte: () => builder,
        lt: () => builder,
        or: (filtro: string) => {
          (orPorTabla[tabla] ??= []).push(filtro);
          return builder;
        },
        then: (resolve: (v: { data: unknown[]; error: null }) => void) => resolve({ data: [], error: null }),
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rolActual,
}));

import NegocioDashboardPage from '@/app/admin/(dashboard)/negocio/page';

const FILTRO_ROBOT = 'source.is.null,source.neq.sales_bot';

describe('Negocio — leads del robot', () => {
  beforeEach(() => {
    rolActual = 'viewer';
    orPorTabla = {};
  });

  it('viewer: la lectura de leads excluye los del robot', async () => {
    await NegocioDashboardPage();
    expect(orPorTabla.leads).toEqual([FILTRO_ROBOT]);
  });

  it('rol nulo: falla cerrado y filtra como viewer', async () => {
    rolActual = null;
    await NegocioDashboardPage();
    expect(orPorTabla.leads).toEqual([FILTRO_ROBOT]);
  });

  it('owner y assistant: la lectura de leads no se filtra', async () => {
    for (const rol of ['owner', 'assistant']) {
      orPorTabla = {};
      rolActual = rol;
      await NegocioDashboardPage();
      expect(orPorTabla.leads).toBeUndefined();
    }
  });
});
