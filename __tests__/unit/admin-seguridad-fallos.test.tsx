/**
 * @jest-environment jsdom
 */

/**
 * Dos fallos de la página de verificación en dos pasos que se quedaban mudos:
 *
 * - Desactivar: si Supabase rechazaba la baja, el diálogo se cerraba sin decir
 *   nada. Aquí el silencio es un dato falso sobre la seguridad de la cuenta.
 * - Lectura: el aviso de fallo solo sabía recargar la página entera.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';

const mockListFactors = jest.fn();
const mockUnenroll = jest.fn();

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    auth: {
      mfa: {
        listFactors: (...args: unknown[]) => mockListFactors(...args),
        unenroll: (...args: unknown[]) => mockUnenroll(...args),
        enroll: jest.fn(),
        challenge: jest.fn(),
        verify: jest.fn(),
      },
    },
  }),
}));

import SecurityPage from '@/app/admin/(dashboard)/security/page';

const FACTOR_ACTIVO = { data: { totp: [{ id: 'factor-1', status: 'verified' }] }, error: null };
const SIN_FACTORES = { data: { totp: [] }, error: null };
const FALLO = { data: null, error: { message: 'network' } };

beforeEach(() => {
  mockListFactors.mockReset();
  mockUnenroll.mockReset();
});

describe('Seguridad — los fallos se dicen', () => {
  it('si la baja falla, se avisa y la verificación sigue figurando activa', async () => {
    mockListFactors.mockResolvedValue(FACTOR_ACTIVO);
    mockUnenroll.mockResolvedValue({ data: null, error: { message: 'rechazado' } });
    render(<SecurityPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Desactivar' }));
    const dialogo = await screen.findByRole('dialog');
    fireEvent.click(within(dialogo).getByRole('button', { name: 'Desactivar' }));

    expect(await screen.findByText(/No se pudo desactivar/)).toBeInTheDocument();
    expect(mockUnenroll).toHaveBeenCalledWith({ factorId: 'factor-1' });
    expect(screen.getByText('Verificación activa')).toBeInTheDocument();
  });

  it('un fallo de lectura se reintenta sin recargar la página', async () => {
    mockListFactors.mockResolvedValueOnce(FALLO).mockResolvedValueOnce(SIN_FACTORES);
    render(<SecurityPage />);

    fireEvent.click(await screen.findByRole('button', { name: 'Reintentar' }));

    await waitFor(() => expect(mockListFactors).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Sin activar')).toBeInTheDocument();
  });
});
