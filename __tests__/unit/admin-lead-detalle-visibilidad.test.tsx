/**
 * @jest-environment jsdom
 */

/**
 * Un `viewer` no debe ver el detalle de un lead del robot ni sus mensajes:
 * se trata como un id inexistente (`notFound()`), y la tabla `messages` ni se consulta.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen } from '@testing-library/react';

let leadActual: Record<string, unknown> | null = null;
let rolActual: string | null = 'viewer';
let tablasConsultadas: string[] = [];

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: (tabla: string) => {
      tablasConsultadas.push(tabla);
      const builder = {
        select: () => builder,
        eq: () => builder,
        order: () => builder,
        single: async () => ({ data: leadActual, error: leadActual ? null : { message: 'no existe' } }),
        then: (resolve: (v: { data: unknown[]; error: null }) => void) => resolve({ data: [], error: null }),
      };
      return builder;
    },
  },
}));

jest.mock('@/lib/admin/auth', () => ({
  getAdminRole: async () => rolActual,
}));

class ErrorNotFound extends Error {}
jest.mock('next/navigation', () => ({
  notFound: () => {
    throw new ErrorNotFound('NEXT_NOT_FOUND');
  },
}));

jest.mock('@/components/admin/IndustrySelector', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/LeadActions', () => ({ __esModule: true, default: () => null }));
jest.mock('@/components/admin/OnboardingLinkButton', () => ({ __esModule: true, default: () => null }));

import LeadDetailPage from '@/app/admin/(dashboard)/leads/[id]/page';

function leadDe(source: string | null) {
  return {
    id: 'lead-1',
    name: 'Cliente de prueba',
    email: 'cliente@example.com',
    status: 'new',
    source,
    conversation_id: 'conv-1',
    created_at: '2026-12-01T10:00:00Z',
  };
}

const params = Promise.resolve({ id: 'lead-1' });

describe('LeadDetailPage — visibilidad de los leads del robot', () => {
  beforeEach(() => {
    leadActual = null;
    rolActual = 'viewer';
    tablasConsultadas = [];
  });

  it('viewer + lead del robot: notFound() y nunca se consulta messages', async () => {
    leadActual = leadDe('sales_bot');
    await expect(LeadDetailPage({ params })).rejects.toBeInstanceOf(ErrorNotFound);
    expect(tablasConsultadas).not.toContain('messages');
  });

  it('rol nulo + lead del robot: falla cerrado con notFound()', async () => {
    rolActual = null;
    leadActual = leadDe('sales_bot');
    await expect(LeadDetailPage({ params })).rejects.toBeInstanceOf(ErrorNotFound);
    expect(tablasConsultadas).not.toContain('messages');
  });

  it('viewer + lead del formulario: se pinta', async () => {
    leadActual = leadDe('contact_form');
    const jsx = await LeadDetailPage({ params });
    render(jsx);
    expect(screen.getByText('Cliente de prueba')).toBeInTheDocument();
  });

  it('assistant + lead del robot: se pinta', async () => {
    rolActual = 'assistant';
    leadActual = leadDe('sales_bot');
    const jsx = await LeadDetailPage({ params });
    render(jsx);
    expect(screen.getByText('Cliente de prueba')).toBeInTheDocument();
    expect(tablasConsultadas).toContain('messages');
  });
});
