/**
 * @jest-environment jsdom
 */

/**
 * La lista de tickets muestra cliente y empresa del lead embebido. Si el lead
 * es del robot, un `viewer` ve el ticket pero no a quién pertenece.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

let rolActual: string | null = 'viewer';
let filasTickets: unknown[] = [];

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: () => {
      let esConteo = false;
      const builder = {
        select: (_cols: string, opts?: { count?: string; head?: boolean }) => {
          esConteo = Boolean(opts?.head);
          return builder;
        },
        order: () => builder,
        range: () => builder,
        eq: () => builder,
        then: (resolve: (v: { data: unknown[] | null; error: null; count: number }) => void) =>
          resolve(esConteo
            ? { data: null, error: null, count: 0 }
            : { data: filasTickets, error: null, count: filasTickets.length }),
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rolActual,
}));

import AdminTicketsPage from '@/app/admin/(dashboard)/tickets/page';

function ticketCon(source: string) {
  return {
    id: 't1',
    title: 'Soporte de prueba',
    status: 'open',
    priority: 'medium',
    lead_id: 'l1',
    assigned_to: null,
    created_at: '2026-12-01T10:00:00Z',
    updated_at: '2026-12-01T10:00:00Z',
    lead: { name: 'Cliente Reservado', company: 'Empresa Reservada', source },
  };
}

async function pintar() {
  render(await AdminTicketsPage({ searchParams: Promise.resolve({}) }));
}

describe('AdminTicketsPage — lead embebido de leads del robot', () => {
  beforeEach(() => {
    rolActual = 'viewer';
    filasTickets = [];
  });

  it('viewer + lead del robot: el ticket se ve, el cliente no', async () => {
    filasTickets = [ticketCon('sales_bot')];
    await pintar();
    expect(screen.getAllByText('Soporte de prueba').length).toBeGreaterThan(0);
    expect(screen.queryByText('Cliente Reservado')).not.toBeInTheDocument();
    expect(screen.queryByText('Empresa Reservada')).not.toBeInTheDocument();
  });

  it('rol nulo + lead del robot: falla cerrado', async () => {
    rolActual = null;
    filasTickets = [ticketCon('sales_bot')];
    await pintar();
    expect(screen.queryByText('Cliente Reservado')).not.toBeInTheDocument();
  });

  it('viewer + lead de otra fuente: el cliente se ve', async () => {
    filasTickets = [ticketCon('contact_form')];
    await pintar();
    expect(screen.getAllByText('Cliente Reservado').length).toBeGreaterThan(0);
  });

  it('assistant + lead del robot: el cliente se ve', async () => {
    rolActual = 'assistant';
    filasTickets = [ticketCon('sales_bot')];
    await pintar();
    expect(screen.getAllByText('Cliente Reservado').length).toBeGreaterThan(0);
  });
});
