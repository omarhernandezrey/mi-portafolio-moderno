/**
 * @jest-environment jsdom
 */

/**
 * Un fallo de Supabase no es «cero leads». Antes `leadsRows ?? []` convertía
 * el error en una lista vacía y el resumen pintaba 0 leads, 0 tickets y
 * $ 0 de ingreso: cifras falsas con aspecto de dato. Si una lectura falla,
 * la página lo dice y no muestra ningún indicador.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

let tablasQueFallan: string[] = [];
let rol = 'owner';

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
        then: (resolve: (v: { data: unknown[] | null; error: { message: string } | null }) => void) => {
          resolve(
            tablasQueFallan.includes(tabla)
              ? { data: null, error: { message: 'fallo simulado' } }
              : { data: [], error: null },
          );
        },
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rol,
}));

import NegocioDashboardPage from '@/app/admin/(dashboard)/negocio/page';

let errorDeConsola: jest.SpyInstance;

beforeEach(() => {
  tablasQueFallan = [];
  rol = 'owner';
  errorDeConsola = jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  errorDeConsola.mockRestore();
});

function esperaElAvisoSinIndicadores() {
  expect(screen.getByText('No se pudo cargar el resumen')).toBeInTheDocument();
  expect(screen.queryByLabelText('Indicadores principales')).not.toBeInTheDocument();
  expect(screen.queryByText(/Sin leads en este periodo/)).not.toBeInTheDocument();
}

describe('NegocioDashboardPage — un fallo de lectura no se pinta como cero', () => {
  it('si falla la lectura de leads, avisa y no muestra indicadores', async () => {
    tablasQueFallan = ['leads'];
    render(await NegocioDashboardPage());
    esperaElAvisoSinIndicadores();
  });

  it('si falla la lectura de tickets, avisa y no muestra indicadores', async () => {
    tablasQueFallan = ['tickets'];
    render(await NegocioDashboardPage());
    esperaElAvisoSinIndicadores();
  });

  it('si falla la lectura de facturas para quien ve ingresos, avisa', async () => {
    tablasQueFallan = ['invoices'];
    render(await NegocioDashboardPage());
    esperaElAvisoSinIndicadores();
  });

  it('quien no ve ingresos no lee facturas: su fallo no le afecta', async () => {
    tablasQueFallan = ['invoices'];
    rol = 'assistant';
    render(await NegocioDashboardPage());
    expect(screen.queryByText('No se pudo cargar el resumen')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Indicadores principales')).toBeInTheDocument();
  });

  it('sin fallos muestra los indicadores', async () => {
    render(await NegocioDashboardPage());
    expect(screen.queryByText('No se pudo cargar el resumen')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Indicadores principales')).toBeInTheDocument();
  });
});
