/**
 * @jest-environment jsdom
 */

/**
 * T-28: un fallo real de Supabase al listar facturas hoy se pinta igual que
 * "Sin facturas" (totales en $0.00) — un dato falso.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { diaEnBogota } from '@/lib/metrics/agrupar';

let errorInvoices: { message: string } | null = null;
let filasInvoices: unknown[] = [];

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: () => {
      const builder = {
        select: () => builder,
        order: () => builder,
        then: (resolve: (v: { data: unknown[] | null; error: { message: string } | null }) => void) =>
          resolve({ data: errorInvoices ? null : filasInvoices, error: errorInvoices }),
      };
      return builder;
    },
  },
}));

import AdminInvoicesPage from '@/app/admin/(dashboard)/invoices/page';

describe('AdminInvoicesPage — estado de error (T-28)', () => {
  beforeEach(() => {
    errorInvoices = null;
    filasInvoices = [];
  });

  it('si Supabase falla, muestra un error con Reintentar, no "Sin facturas" con totales en cero', async () => {
    errorInvoices = { message: 'tabla caída' };

    const jsx = await AdminInvoicesPage();
    render(jsx);

    expect(screen.queryByText('Sin facturas')).not.toBeInTheDocument();
    expect(screen.queryByText('Total facturado')).not.toBeInTheDocument();
    expect(screen.getByText('No se pudo cargar esta información')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument();
  });

  it('sin facturas de verdad (sin error): sigue mostrando "Sin facturas" y los totales en cero', async () => {
    const jsx = await AdminInvoicesPage();
    render(jsx);

    expect(screen.getAllByText('Sin facturas').length).toBeGreaterThan(0);
    expect(screen.getByText('Total facturado')).toBeInTheDocument();
    expect(screen.queryByText('No se pudo cargar esta información')).not.toBeInTheDocument();
  });
});

function factura(i: number) {
  const ahora = new Date();
  // La serie mensual cuenta los meses en hora de Bogotá; el día de emisión
  // también, o entre las 19:00 y la medianoche del último día del mes (ya mes
  // siguiente en UTC) la factura de «hoy» caería fuera de la serie.
  const hoy = diaEnBogota(ahora) as string;
  return {
    id: `f-${i}`,
    invoice_number: `F-${i}`,
    status: 'sent',
    total: 100,
    currency: 'USD',
    issue_date: hoy,
    due_date: hoy,
    created_at: ahora.toISOString(),
    lead: null,
  };
}

describe('AdminInvoicesPage — «Facturado por mes» solo con la lectura completa', () => {
  beforeEach(() => {
    errorInvoices = null;
    filasInvoices = [];
  });

  it('con facturas vigentes dibuja la serie mensual de su moneda', async () => {
    filasInvoices = [factura(1), factura(2)];

    render(await AdminInvoicesPage());

    expect(screen.getByRole('heading', { name: 'Facturado por mes, USD' })).toBeInTheDocument();
  });

  it('si la lectura llega al tope de PostgREST no dibuja la serie: podrían faltar facturas', async () => {
    // La lectura va ordenada por `created_at`, pero la serie agrupa por fecha de
    // emisión: con el tope alcanzado, la fila que falta puede caer en cualquier mes.
    filasInvoices = Array.from({ length: 1000 }, (_, i) => (i === 0 ? factura(i) : { ...factura(i), issue_date: '2000-01-01' }));

    render(await AdminInvoicesPage());

    expect(screen.queryByRole('heading', { name: /Facturado por mes/ })).not.toBeInTheDocument();
    expect(screen.getByText('Total facturado')).toBeInTheDocument();
  });
});
