/**
 * @jest-environment jsdom
 */

/**
 * T-29: el botón de borrar en la tarjeta móvil de un suscriptor era
 * `h-9 w-9` (36px) — por debajo del objetivo táctil de 44px.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, within } from '@testing-library/react';

const mockAdminFetch = jest.fn();
jest.mock('@/lib/admin/client-fetch', () => {
  const actual = jest.requireActual('@/lib/admin/client-fetch');
  return { ...actual, adminFetch: (...args: unknown[]) => mockAdminFetch(...args) };
});

import SubscribersPage from '@/app/admin/(dashboard)/subscribers/page';

// Headless UI (RowActionsMenu) observa tamaños con ResizeObserver; jsdom no lo trae.
class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
beforeAll(() => {
  // @ts-expect-error — jsdom no implementa ResizeObserver.
  global.ResizeObserver = ResizeObserverMock;
});

// El borrado ya no es un botón suelto en la tarjeta móvil: vive en el menú de
// acciones de la fila (RowActionsMenu), que `DataTable` monta igual en la
// tarjeta de móvil y en la tabla de escritorio. La garantía de 44 px pasa al
// disparador del menú (y a sus ítems, `min-h-11`).
describe('SubscribersPage — acciones de fila a 44px (T-29)', () => {
  it('el disparador del menú de acciones (donde está Eliminar) lleva h-11 w-11, también en la tarjeta móvil', async () => {
    mockAdminFetch.mockResolvedValueOnce({
      data: [
        {
          id: 'sub-1',
          email: 'ada@example.com',
          source: 'newsletter',
          consent_at: '2026-11-17T00:00:00Z',
          followup_sent_at: null,
          created_at: '2026-11-17T00:00:00Z',
          confirmed: true,
          confirmation_token: null,
          unsubscribed_at: null,
        },
      ],
      counts: { total: 1, confirmed: 1, pending: 0, unsubscribed: 0 },
    });

    render(<SubscribersPage />);

    const tarjetaMovil = await screen.findByRole('list', { name: 'Suscriptores' });
    const boton = within(tarjetaMovil).getByRole('button', { name: 'Más acciones para ada@example.com' });
    expect(boton.className).toContain('h-11');
    expect(boton.className).toContain('w-11');
  });
});
