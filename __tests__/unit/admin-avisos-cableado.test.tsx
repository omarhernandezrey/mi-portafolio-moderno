/**
 * @jest-environment jsdom
 */

/**
 * Cableado de la campana de extremo a extremo, SIN simular el hook: el armazón
 * dentro de `AdminClientWrapper` (que trae el `ToastProvider`), `adminFetch`
 * real y solo `fetch` simulado. Comprueba que la ruta se consulta, que la
 * campana pinta la cuenta, que un evento de actualización reconsulta y anuncia
 * lo nuevo, y que una sesión caducada en el sondeo no expulsa de la página.
 */
import '@testing-library/jest-dom';
import React from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';

jest.mock('next/navigation', () => ({
  usePathname: () => '/admin/negocio',
}));

jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({ auth: { signOut: jest.fn().mockResolvedValue({ error: null }) } }),
}));

// Se retiran todas las props de animación que usan `AdminNav` y `Toast`.
jest.mock('framer-motion', () => {
  const quitarProps = (props: Record<string, unknown>) =>
    Object.fromEntries(
      Object.entries(props).filter(
        ([clave]) => !['initial', 'animate', 'exit', 'transition', 'layout'].includes(clave),
      ),
    );
  return {
    motion: {
      div: ({ children, ...props }: Record<string, unknown>) => (
        <div {...quitarProps(props)}>{children as React.ReactNode}</div>
      ),
    },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  };
});

import AdminClientWrapper from '@/components/admin/AdminClientWrapper';
import AdminFrame from '@/components/admin/AdminFrame';
import { EVENTO_ACTUALIZAR_AVISOS } from '@/lib/admin/avisosActualizar';
import {
  avisosNuevos,
  componerAvisosPanel,
  etiquetaCampana,
  textoAvisoEmergente,
  type AvisosPanel,
} from '@/lib/admin/avisosPanel';
import { RUTA_AVISOS } from '@/hooks/useAvisosPanel';

// Headless UI posiciona el panel de la campana con floating-ui, que observa tamaños; jsdom no trae `ResizeObserver`.
class ResizeObserverMock {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => {
  (globalThis as unknown as { ResizeObserver: unknown }).ResizeObserver = ResizeObserverMock;
});

const leadDePrueba = (n: number, hora: number) => ({
  id: `prueba-${n}`,
  name: `Lead de prueba ${n}`,
  source: null,
  createdAt: `2026-03-10T${String(hora).padStart(2, '0')}:00:00.000Z`,
});

const avisosCon = (...leads: ReturnType<typeof leadDePrueba>[]): AvisosPanel =>
  componerAvisosPanel({
    bot: null,
    leads: { nuevosOtrasFuentes: leads.length, nuevosVisibles: leads.length, recientes: leads },
  });

const respuesta = (cuerpo: unknown, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  text: async () => JSON.stringify(cuerpo),
  json: async () => cuerpo,
});

const montar = () =>
  render(
    <AdminClientWrapper>
      <AdminFrame role="owner" email="usuario@example.com">
        <p>Contenido de prueba</p>
      </AdminFrame>
    </AdminClientWrapper>,
  );

describe('campana de avisos cableada en el armazón', () => {
  const fetchOriginal = global.fetch;
  const mockFetch = jest.fn();

  beforeEach(() => {
    mockFetch.mockReset();
    global.fetch = mockFetch as unknown as typeof fetch;
  });

  afterEach(() => {
    global.fetch = fetchOriginal;
  });

  it('consulta la ruta de avisos y la campana muestra la cuenta', async () => {
    const avisos = avisosCon(leadDePrueba(1, 10));
    mockFetch.mockResolvedValue(respuesta(avisos));
    montar();

    expect((await screen.findAllByRole('button', { name: etiquetaCampana(avisos) })).length).toBe(2);
    expect(mockFetch).toHaveBeenCalledWith(RUTA_AVISOS, expect.objectContaining({ signal: expect.anything() }));
  });

  it('un evento de actualización reconsulta y anuncia el aviso nuevo', async () => {
    const primera = avisosCon(leadDePrueba(1, 10));
    const segunda = avisosCon(leadDePrueba(2, 11), leadDePrueba(1, 10));
    mockFetch.mockResolvedValueOnce(respuesta(primera)).mockResolvedValueOnce(respuesta(segunda));
    montar();
    await screen.findAllByRole('button', { name: etiquetaCampana(primera) });
    const anuncio = textoAvisoEmergente(avisosNuevos(primera, segunda));
    expect(anuncio).toContain('Lead de prueba 2');
    expect(screen.queryByText(anuncio ?? '')).not.toBeInTheDocument();

    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });

    expect(await screen.findByText(anuncio ?? '')).toBeInTheDocument();
    expect(mockFetch).toHaveBeenCalledTimes(2);
    expect(await screen.findAllByRole('button', { name: etiquetaCampana(segunda) })).toHaveLength(2);
  });

  it('con avisosDeEjemplo no consulta la red y las dos campanas muestran el ejemplo', async () => {
    const ejemplo = avisosCon(leadDePrueba(7, 9), leadDePrueba(8, 8));
    render(
      <AdminClientWrapper>
        <AdminFrame role="owner" email="usuario@example.com" avisosDeEjemplo={ejemplo}>
          <p>Contenido de prueba</p>
        </AdminFrame>
      </AdminClientWrapper>,
    );

    expect(await screen.findAllByRole('button', { name: etiquetaCampana(ejemplo) })).toHaveLength(2);
    expect(mockFetch).not.toHaveBeenCalled();

    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await act(async () => {
      await Promise.resolve();
    });

    expect(mockFetch).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: etiquetaCampana(ejemplo) })).toHaveLength(2);
  });

  it('una respuesta 401 del sondeo no cambia window.location', async () => {
    const antes = window.location.href;
    mockFetch.mockResolvedValue(respuesta({ error: 'No autenticado' }, 401));
    montar();

    await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));
    // Deja que la promesa rechazada se asiente antes de comprobar.
    await act(async () => {
      await Promise.resolve();
    });
    expect(window.location.href).toBe(antes);
    expect(screen.getByText('Contenido de prueba')).toBeInTheDocument();
  });
});
