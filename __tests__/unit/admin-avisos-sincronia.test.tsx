/**
 * @jest-environment jsdom
 */

/**
 * El contador de la campana no debe quedarse viejo entre sondeos: abrir una
 * conversación, cambiar el estado de un lead y refrescar la bandeja le piden a
 * la campana que consulte ya (`pedirActualizarAvisos`).
 */
import '@testing-library/jest-dom';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { EVENTO_ACTUALIZAR_AVISOS, pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

// `useRouter` estable: un objeto nuevo por render reiniciaría los efectos de la bandeja.
const mockRouter = { refresh: jest.fn() };
jest.mock('next/navigation', () => ({
  useRouter: () => mockRouter,
}));

const mockAdminFetch = jest.fn();
jest.mock('@/lib/admin/client-fetch', () => ({
  adminFetch: (...args: unknown[]) => mockAdminFetch(...args),
}));

const mockToast = { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock('@/hooks/useAdminToast', () => ({
  useAdminToast: () => mockToast,
}));

// Canal de Realtime simulado que captura los manejadores de `on`.
const manejadores: Array<() => void> = [];
const mockCanal = {
  on: jest.fn((_tipo: string, _filtro: unknown, manejador: () => void) => {
    manejadores.push(manejador);
    return mockCanal;
  }),
  subscribe: jest.fn(() => mockCanal),
};
jest.mock('@/lib/supabase/client', () => ({
  createClient: () => ({
    channel: () => mockCanal,
    removeChannel: jest.fn().mockResolvedValue('ok'),
  }),
}));

import SincronizarAvisos from '@/components/admin/SincronizarAvisos';
import LeadActions from '@/components/admin/LeadActions';
import BandejaEnVivo from '@/components/admin/bot/BandejaEnVivo';

/** Cuenta cuántas veces se despachó el evento de actualización mientras dura la prueba. */
function contarEventos() {
  const oyente = jest.fn();
  window.addEventListener(EVENTO_ACTUALIZAR_AVISOS, oyente);
  return { oyente, detener: () => window.removeEventListener(EVENTO_ACTUALIZAR_AVISOS, oyente) };
}

let contador: ReturnType<typeof contarEventos>;

beforeEach(() => {
  jest.clearAllMocks();
  manejadores.length = 0;
  contador = contarEventos();
});

afterEach(() => {
  contador.detener();
  jest.useRealTimers();
});

describe('pedirActualizarAvisos', () => {
  it('despacha EVENTO_ACTUALIZAR_AVISOS en window', () => {
    pedirActualizarAvisos();
    expect(contador.oyente).toHaveBeenCalledTimes(1);
    expect(contador.oyente.mock.calls[0][0]).toBeInstanceOf(Event);
  });
});

describe('SincronizarAvisos', () => {
  it('dispara al montar y no pinta nada', () => {
    const { container } = render(<SincronizarAvisos sello="prueba-1:2026-03-10T10:00:00.000Z" />);
    expect(contador.oyente).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });

  it('dispara de nuevo al cambiar el sello, pero no al re-renderizar con el mismo', () => {
    const { rerender } = render(<SincronizarAvisos sello="prueba-1:a" />);
    rerender(<SincronizarAvisos sello="prueba-1:a" />);
    expect(contador.oyente).toHaveBeenCalledTimes(1);

    rerender(<SincronizarAvisos sello="prueba-1:b" />);
    expect(contador.oyente).toHaveBeenCalledTimes(2);
  });
});

describe('LeadActions', () => {
  it('dispara una vez tras cambiar el estado con éxito', async () => {
    mockAdminFetch.mockResolvedValue({ ok: true });
    render(<LeadActions leadId="prueba-1" currentStatus="new" />);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar contacto' }));

    await waitFor(() => expect(mockRouter.refresh).toHaveBeenCalledTimes(1));
    expect(contador.oyente).toHaveBeenCalledTimes(1);
  });

  it('no dispara si el cambio de estado falla', async () => {
    mockAdminFetch.mockRejectedValue(new Error('Fallo de prueba'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    render(<LeadActions leadId="prueba-1" currentStatus="new" />);

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar contacto' }));

    await waitFor(() => expect(mockToast.error).toHaveBeenCalledWith('Fallo de prueba'));
    expect(mockRouter.refresh).not.toHaveBeenCalled();
    expect(contador.oyente).not.toHaveBeenCalled();
  });
});

describe('BandejaEnVivo', () => {
  beforeEach(() => jest.useFakeTimers());

  it('bandeja sin Realtime: a los 15 s hay refresco y evento', () => {
    render(<BandejaEnVivo enVivo={false} />);
    expect(mockRouter.refresh).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).toHaveBeenCalledTimes(1);
  });

  it('bandeja con Realtime: al llegar un cambio y pasar 500 ms hay refresco y evento', () => {
    render(<BandejaEnVivo enVivo />);
    expect(manejadores.length).toBeGreaterThan(0);

    act(() => {
      manejadores[0]();
      jest.advanceTimersByTime(500);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).toHaveBeenCalledTimes(1);
  });

  // Estados del canal que activan el intervalo de respaldo (`activarRespaldo`).
  const estadosDeFallo = ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'] as const;

  it.each(estadosDeFallo)('bandeja con Realtime que falla (%s): el respaldo a los 15 s refresca y dispara el evento', (estado) => {
    mockCanal.subscribe.mockImplementationOnce(((alEstado: (s: string) => void) => {
      alEstado(estado);
      return mockCanal;
    }) as never);
    render(<BandejaEnVivo enVivo />);
    expect(mockRouter.refresh).not.toHaveBeenCalled();

    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).toHaveBeenCalledTimes(1);
  });

  it('detalle con Realtime que falla: el respaldo refresca pero NO dispara el evento', () => {
    mockCanal.subscribe.mockImplementationOnce(((alEstado: (s: string) => void) => {
      alEstado('CHANNEL_ERROR');
      return mockCanal;
    }) as never);
    render(<BandejaEnVivo conversacionId="prueba-1" enVivo />);

    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).not.toHaveBeenCalled();
  });

  it('detalle sin Realtime: refresca pero NO dispara el evento', () => {
    render(<BandejaEnVivo conversacionId="prueba-1" enVivo={false} />);

    act(() => {
      jest.advanceTimersByTime(15_000);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).not.toHaveBeenCalled();
  });

  it('detalle con Realtime: refresca pero NO dispara el evento', () => {
    render(<BandejaEnVivo conversacionId="prueba-1" enVivo />);
    expect(manejadores.length).toBeGreaterThan(0);

    act(() => {
      manejadores[0]();
      jest.advanceTimersByTime(500);
    });

    expect(mockRouter.refresh).toHaveBeenCalledTimes(1);
    expect(contador.oyente).not.toHaveBeenCalled();
  });

  describe('desmontaje con Realtime: ningún respaldo sobrevive', () => {
    /** Captura el callback de estado del canal para entregarlo a mano, como hace la librería. */
    function capturarEstado() {
      let alEstado: ((s: string) => void) | null = null;
      mockCanal.subscribe.mockImplementationOnce(((fn: (s: string) => void) => {
        alEstado = fn;
        return mockCanal;
      }) as never);
      return (s: string) => {
        if (!alEstado) throw new Error('subscribe no se llamó');
        alEstado(s);
      };
    }

    it('bandeja: SUBSCRIBED, desmontar y luego CLOSED no deja intervalo (ni refresco ni evento)', () => {
      const entregar = capturarEstado();
      const { unmount } = render(<BandejaEnVivo enVivo />);
      act(() => entregar('SUBSCRIBED'));
      unmount();
      act(() => entregar('CLOSED'));

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      expect(mockRouter.refresh).not.toHaveBeenCalled();
      expect(contador.oyente).not.toHaveBeenCalled();
    });

    it('detalle: SUBSCRIBED, desmontar y luego CLOSED no deja intervalo', () => {
      const entregar = capturarEstado();
      const { unmount } = render(<BandejaEnVivo conversacionId="prueba-1" enVivo />);
      act(() => entregar('SUBSCRIBED'));
      unmount();
      act(() => entregar('CLOSED'));

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      expect(mockRouter.refresh).not.toHaveBeenCalled();
    });

    it('desmontar estando ya en respaldo: CLOSED posterior no lo reactiva', () => {
      const entregar = capturarEstado();
      const { unmount } = render(<BandejaEnVivo enVivo />);
      act(() => entregar('CHANNEL_ERROR'));
      unmount();
      act(() => entregar('CLOSED'));

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      expect(mockRouter.refresh).not.toHaveBeenCalled();
    });
  });
});

describe('página de detalle de la conversación', () => {
  // Guardarraíl de fuente: es un componente de servidor async sin prueba de render, así que se lee su código.
  const fuente = fs.readFileSync(path.join(process.cwd(), 'src/app/admin/(dashboard)/bot/[id]/page.tsx'), 'utf8');

  it('monta <SincronizarAvisos> con un sello que cambia con c.id y c.ultimoMensajeClienteAt', () => {
    const uso = /<SincronizarAvisos\b[^>]*?\bsello=([\s\S]*?)\/>/.exec(fuente);
    expect(uso).not.toBeNull();
    const sello = uso?.[1] ?? '';
    expect(sello).toContain('c.id');
    expect(sello).toContain('c.ultimoMensajeClienteAt');
  });
});
