/**
 * @jest-environment jsdom
 */

/**
 * T-28: un fallo real de Supabase al listar leads hoy se pinta igual que
 * "no se encontraron oportunidades con esos filtros" — un dato falso. Este
 * test cubre solo el comportamiento nuevo (ambas vistas, móvil y escritorio,
 * comparten el mismo `<table>`/lista en el DOM de jsdom sin media queries).
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { ToastProvider } from '@/components/ui/Toast';

let errorLeads: { message: string } | null = null;
let filasLeads: unknown[] = [];
let rolActual: string | null = 'owner';
let llamadasOr: string[] = [];

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: () => {
      const builder = {
        select: () => builder,
        order: () => builder,
        range: () => builder,
        or: (filtro: string) => {
          llamadasOr.push(filtro);
          return builder;
        },
        eq: () => builder,
        then: (resolve: (v: { data: unknown[] | null; error: { message: string } | null; count: number | null }) => void) =>
          resolve({ data: errorLeads ? null : filasLeads, error: errorLeads, count: errorLeads ? null : filasLeads.length }),
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rolActual,
}));

import AdminLeadsPage from '@/app/admin/(dashboard)/leads/page';

function searchParams(params: Record<string, string> = {}) {
  return Promise.resolve(params);
}

describe('AdminLeadsPage — estado de error (T-28)', () => {
  beforeEach(() => {
    errorLeads = null;
    filasLeads = [];
    rolActual = 'owner';
    llamadasOr = [];
  });

  it('si Supabase falla, muestra un error con Reintentar, no "Sin resultados"', async () => {
    errorLeads = { message: 'tabla caída' };

    const jsx = await AdminLeadsPage({ searchParams: searchParams() });
    render(<ToastProvider>{jsx}</ToastProvider>);

    expect(screen.queryByText('Sin resultados')).not.toBeInTheDocument();
    expect(screen.getAllByText('No se pudo cargar esta información').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('button', { name: 'Reintentar' }).length).toBeGreaterThan(0);
  });

  it('sin leads de verdad (sin error): sigue mostrando "Sin resultados", no el error', async () => {
    const jsx = await AdminLeadsPage({ searchParams: searchParams() });
    render(<ToastProvider>{jsx}</ToastProvider>);

    expect(screen.getAllByText('Sin resultados').length).toBeGreaterThan(0);
    expect(screen.queryByText('No se pudo cargar esta información')).not.toBeInTheDocument();
  });
});

const FILTRO_ROBOT = 'source.is.null,source.neq.sales_bot';

describe('AdminLeadsPage — quién ve los leads del robot', () => {
  beforeEach(() => {
    errorLeads = null;
    filasLeads = [];
    rolActual = 'owner';
    llamadasOr = [];
  });

  it('viewer: la consulta excluye los leads del robot', async () => {
    rolActual = 'viewer';
    await AdminLeadsPage({ searchParams: searchParams() });
    expect(llamadasOr).toEqual([FILTRO_ROBOT]);
  });

  it('owner: la consulta no se filtra', async () => {
    rolActual = 'owner';
    await AdminLeadsPage({ searchParams: searchParams() });
    expect(llamadasOr).toEqual([]);
  });

  it('assistant: la consulta no se filtra', async () => {
    rolActual = 'assistant';
    await AdminLeadsPage({ searchParams: searchParams() });
    expect(llamadasOr).toEqual([]);
  });

  it('rol nulo: falla cerrado y filtra como viewer', async () => {
    rolActual = null;
    await AdminLeadsPage({ searchParams: searchParams() });
    expect(llamadasOr).toEqual([FILTRO_ROBOT]);
  });

  it('viewer con búsqueda: llegan los dos .or() (se combinan con AND)', async () => {
    rolActual = 'viewer';
    await AdminLeadsPage({ searchParams: searchParams({ q: 'ana' }) });
    expect(llamadasOr).toHaveLength(2);
    expect(llamadasOr[0]).toContain('name.ilike.%ana%');
    expect(llamadasOr).toContain(FILTRO_ROBOT);
  });
});

describe('AdminLeadsPage — origen del lead', () => {
  beforeEach(() => {
    errorLeads = null;
    rolActual = 'owner';
    llamadasOr = [];
  });

  // Medido en navegador: como columna propia añadía 105 px y, con datos corrientes, la tabla
  // dejaba de caber a 1152 px (donde antes cabía) y recortaba el botón de abrir el lead.
  it('muestra el origen de cada lead en la celda «Recibido», sin columna propia', async () => {
    filasLeads = [
      { id: 'a', name: 'Ana', created_at: '2026-12-01T10:00:00Z', source: 'sales_bot' },
      { id: 'b', name: 'Beto', created_at: '2026-12-02T10:00:00Z', source: null },
    ];
    const jsx = await AdminLeadsPage({ searchParams: searchParams() });
    render(<ToastProvider>{jsx}</ToastProvider>);

    const tabla = screen.getByRole('table');
    const cabeceras = within(tabla)
      .getAllByRole('columnheader')
      .map((c) => c.textContent?.trim());
    expect(cabeceras).not.toContain('Origen');
    const iRecibido = cabeceras.indexOf('Recibido');
    expect(iRecibido).toBeGreaterThan(-1);

    const celdaRecibido = (nombre: string) => within(tabla).getByText(nombre).closest('tr')?.children[iRecibido];
    expect(celdaRecibido('Ana')).toHaveTextContent('Origen: Robot de ventas');
    expect(celdaRecibido('Beto')).toHaveTextContent('Origen: Sin dato');

    // Una vez en la tarjeta de móvil y otra en la tabla de escritorio. Se busca con su etiqueta
    // porque «Sin dato» también lo pintan otras celdas vacías.
    const conOrigen = (etiqueta: string) =>
      screen.getAllByText((_texto, el) => el?.textContent === `Origen: ${etiqueta}`);
    expect(conOrigen('Robot de ventas')).toHaveLength(2);
    expect(conOrigen('Sin dato')).toHaveLength(2);
  });
});
