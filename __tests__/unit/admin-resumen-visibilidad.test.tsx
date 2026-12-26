/**
 * @jest-environment jsdom
 */

/**
 * El conteo de leads del mes en el resumen no debe incluir los del robot
 * cuando quien mira es un `viewer`: una cifra con ellos delataría su existencia.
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
        gte: () => builder,
        lt: () => builder,
        in: () => builder,
        neq: () => builder,
        eq: () => builder,
        order: () => builder,
        limit: async () => ({ data: [], error: null }),
        or: (filtro: string) => {
          (orPorTabla[tabla] ??= []).push(filtro);
          return builder;
        },
        then: (resolve: (v: { count: number; error: null }) => void) => resolve({ count: 0, error: null }),
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rolActual,
}));

import PortafolioDashboardPage from '@/app/admin/(dashboard)/(resumen)/page';

const FILTRO_ROBOT = 'source.is.null,source.neq.sales_bot';

describe('Resumen — leads del robot', () => {
  beforeEach(() => {
    rolActual = 'viewer';
    orPorTabla = {};
  });

  it('viewer: el conteo de leads excluye los del robot', async () => {
    await PortafolioDashboardPage();
    expect(orPorTabla.leads).toEqual([FILTRO_ROBOT]);
  });

  it('rol nulo: falla cerrado y filtra como viewer', async () => {
    rolActual = null;
    await PortafolioDashboardPage();
    expect(orPorTabla.leads).toEqual([FILTRO_ROBOT]);
  });

  it('owner y assistant: el conteo no se filtra', async () => {
    for (const rol of ['owner', 'assistant']) {
      orPorTabla = {};
      rolActual = rol;
      await PortafolioDashboardPage();
      expect(orPorTabla.leads).toBeUndefined();
    }
  });
});
