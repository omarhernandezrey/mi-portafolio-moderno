/**
 * @jest-environment jsdom
 */

/**
 * T-30: el menú «más acciones» de un suscriptor no tenía Escape, clic fuera
 * ni foco, y el borrado usaba `window.confirm` nativo. Cubre las tres
 * piezas de accesibilidad y el `ConfirmDialog` nuevo.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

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

// `DataTable` pinta el dato dos veces (tarjetas + tabla) y jsdom no aplica el
// CSS que oculta una según el ancho: se ancla a la tabla de escritorio. El
// menú (Headless UI) abre en `pointerdown`, así que se usa `userEvent`.
async function abrirMenu() {
  const tabla = within(await screen.findByRole('table'));
  const disparador = tabla.getByRole('button', { name: 'Más acciones para ada@example.com' });
  await userEvent.click(disparador);
  return { disparador, menu: await screen.findByRole('menu') };
}

function subscriber(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: 'sub-1',
    email: 'ada@example.com',
    source: 'newsletter',
    consent_at: '2026-11-17T00:00:00Z',
    followup_sent_at: null,
    created_at: '2026-11-17T00:00:00Z',
    confirmed: true,
    confirmation_token: null,
    unsubscribed_at: null,
    ...overrides,
  };
}

beforeEach(() => {
  mockAdminFetch.mockReset();
});

describe('SubscribersPage — menú accesible y borrado con ConfirmDialog (T-30)', () => {
  it('Escape cierra el menú y devuelve el foco al botón que lo abrió', async () => {
    mockAdminFetch.mockResolvedValueOnce({ data: [subscriber()], counts: { total: 1, confirmed: 1, pending: 0, unsubscribed: 0 } });
    render(<SubscribersPage />);

    const { disparador, menu } = await abrirMenu();
    expect(menu).toHaveAccessibleName('Más acciones para ada@example.com');

    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(menu).not.toBeInTheDocument());
    expect(disparador).toHaveFocus();
  });

  it('un clic fuera del menú lo cierra', async () => {
    mockAdminFetch.mockResolvedValueOnce({ data: [subscriber()], counts: { total: 1, confirmed: 1, pending: 0, unsubscribed: 0 } });
    render(<SubscribersPage />);

    const { menu } = await abrirMenu();

    await userEvent.click(document.body);
    await waitFor(() => expect(menu).not.toBeInTheDocument());
  });

  it('borrar desde el menú abre el ConfirmDialog; confirmar manda el DELETE', async () => {
    mockAdminFetch.mockResolvedValueOnce({ data: [subscriber()], counts: { total: 1, confirmed: 1, pending: 0, unsubscribed: 0 } });
    render(<SubscribersPage />);

    await abrirMenu();
    await userEvent.click(screen.getByRole('menuitem', { name: /Eliminar suscriptor/ }));

    const dialogo = await screen.findByRole('dialog', { name: 'Eliminar suscriptor' });
    expect(mockAdminFetch).toHaveBeenCalledTimes(1); // solo la carga inicial

    mockAdminFetch.mockResolvedValueOnce(undefined);
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar' }));

    await waitFor(() =>
      expect(mockAdminFetch).toHaveBeenCalledWith('/api/admin/subscribers/sub-1', { method: 'DELETE' }),
    );
    await waitFor(() => expect(dialogo).not.toBeInTheDocument());
  });
});
