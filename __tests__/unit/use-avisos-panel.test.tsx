/** @jest-environment jsdom */
import { act, renderHook } from '@testing-library/react';
import { componerAvisosPanel, textoAvisoEmergente, avisosNuevos, type AvisosPanel } from '@/lib/admin/avisosPanel';
import { EVENTO_ACTUALIZAR_AVISOS } from '@/lib/admin/avisosActualizar';
import { INTERVALO_AVISOS_MS, RUTA_AVISOS, useAvisosPanel } from '@/hooks/useAvisosPanel';

jest.mock('@/lib/admin/client-fetch', () => ({
  ...jest.requireActual('@/lib/admin/client-fetch'),
  adminFetch: jest.fn(),
}));
jest.mock('@/hooks/useAdminToast', () => ({ useAdminToast: jest.fn() }));

import { adminFetch, AdminApiError } from '@/lib/admin/client-fetch';
import { useAdminToast } from '@/hooks/useAdminToast';

const fetchMock = adminFetch as jest.Mock;
const toastMock = useAdminToast as jest.Mock;
const info = jest.fn();

function avisosCon(...ids: number[]): AvisosPanel {
  return componerAvisosPanel({
    bot: null,
    leads: {
      nuevosOtrasFuentes: ids.length,
      nuevosVisibles: ids.length,
      recientes: ids.map((n) => ({
        id: `prueba-${n}`,
        name: `Lead de prueba ${n}`,
        source: 'web',
        createdAt: `2025-01-0${n}T10:00:00.000Z`,
      })),
    },
  });
}

const vaciar = async () => {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
};

function visibilidad(valor: 'visible' | 'hidden') {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => valor });
}

beforeEach(() => {
  jest.useFakeTimers();
  fetchMock.mockReset();
  info.mockReset();
  toastMock.mockReset();
  toastMock.mockReturnValue({ info });
  visibilidad('visible');
});

afterEach(() => {
  jest.useRealTimers();
});

const montar = (ruta = '/admin', extra: { avisosFijos?: AvisosPanel } = {}) =>
  renderHook((p: { ruta: string; avisosFijos?: AvisosPanel }) => useAvisosPanel(p), {
    initialProps: { ruta, ...extra },
  });

describe('useAvisosPanel', () => {
  it('consulta al montar con redirectOnUnauthorized false y signal', async () => {
    const cuerpo = avisosCon(1);
    fetchMock.mockResolvedValue(cuerpo);
    const { result } = montar();
    expect(result.current).toEqual({ avisos: null, fallo: false });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [ruta, opc] = fetchMock.mock.calls[0];
    expect(ruta).toBe(RUTA_AVISOS);
    expect(opc.redirectOnUnauthorized).toBe(false);
    expect(opc.signal).toBeInstanceOf(AbortSignal);
    expect(result.current).toEqual({ avisos: cuerpo, fallo: false });
  });

  it('la primera carga no lanza aviso emergente', async () => {
    fetchMock.mockResolvedValue(avisosCon(1, 2));
    montar();
    await vaciar();
    expect(info).not.toHaveBeenCalled();
  });

  it('avisa de uno nuevo y de varios; sin nuevos no avisa', async () => {
    const a = avisosCon(1);
    const b = avisosCon(1, 2);
    const c = avisosCon(1, 2, 3, 4);
    fetchMock.mockResolvedValueOnce(a).mockResolvedValueOnce(b).mockResolvedValueOnce(b).mockResolvedValueOnce(c);
    montar();
    await vaciar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(info).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenLastCalledWith(textoAvisoEmergente(avisosNuevos(a, b)));
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(info).toHaveBeenCalledTimes(1);
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(info).toHaveBeenCalledTimes(2);
    expect(info).toHaveBeenLastCalledWith('2 avisos nuevos');
  });

  it('reconsulta por intervalo, no con la pestaña oculta y sí al volver a verse', async () => {
    fetchMock.mockResolvedValue(avisosCon(1));
    montar();
    await vaciar();
    act(() => {
      jest.advanceTimersByTime(INTERVALO_AVISOS_MS);
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    visibilidad('hidden');
    act(() => {
      jest.advanceTimersByTime(INTERVALO_AVISOS_MS);
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    visibilidad('visible');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('visibilitychange a oculta no consulta', async () => {
    fetchMock.mockResolvedValue(avisosCon(1));
    montar();
    await vaciar();
    visibilidad('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('el evento reconsulta con la pestaña visible y no con la oculta', async () => {
    fetchMock.mockResolvedValue(avisosCon(1));
    montar();
    await vaciar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    visibilidad('hidden');
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('cambiar la ruta reconsulta, incluso con la pestaña oculta', async () => {
    fetchMock.mockResolvedValue(avisosCon(1));
    const { rerender } = montar('/admin');
    await vaciar();
    visibilidad('hidden');
    rerender({ ruta: '/admin/leads' });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([500, 401])('un fallo %s deja fallo y conserva los avisos; el siguiente acierto lo limpia', async (status) => {
    const bueno = avisosCon(1);
    fetchMock
      .mockResolvedValueOnce(bueno)
      .mockRejectedValueOnce(new AdminApiError('x', status))
      .mockResolvedValueOnce(bueno);
    const { result } = montar();
    await vaciar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(result.current).toEqual({ avisos: bueno, fallo: true });
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(result.current).toEqual({ avisos: bueno, fallo: false });
  });

  it('un cuerpo inválido es un fallo y no avisa', async () => {
    fetchMock.mockResolvedValueOnce(avisosCon(1)).mockResolvedValueOnce({ cualquier: 'cosa' });
    const { result } = montar();
    await vaciar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(result.current.fallo).toBe(true);
    expect(result.current.avisos).not.toBeNull();
    expect(info).not.toHaveBeenCalled();
  });

  it('una respuesta lenta no pisa a la nueva y su cancelación no es fallo', async () => {
    const lenta = avisosCon(1);
    const rapida = avisosCon(2);
    let resolverLenta: (v: unknown) => void = () => undefined;
    let senalLenta: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(
      (_r: string, o: { signal: AbortSignal }) =>
        new Promise((res) => {
          senalLenta = o.signal;
          resolverLenta = res;
        })
    );
    fetchMock.mockResolvedValueOnce(rapida);
    const { result } = montar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(senalLenta?.aborted).toBe(true);
    expect(result.current).toEqual({ avisos: rapida, fallo: false });
    await act(async () => {
      resolverLenta(lenta);
      await Promise.resolve();
    });
    expect(result.current).toEqual({ avisos: rapida, fallo: false });
  });

  it('una cancelación que rechaza no marca fallo', async () => {
    let senal: AbortSignal | undefined;
    fetchMock.mockImplementationOnce(
      (_r: string, o: { signal: AbortSignal }) =>
        new Promise((_res, rej) => {
          senal = o.signal;
          o.signal.addEventListener('abort', () => rej(new DOMException('abortada', 'AbortError')));
        })
    );
    // La segunda consulta se queda en curso: así el único cambio de estado posible es el de la
    // cancelación. Si resolviera bien, su acierto taparía un `fallo` puesto por la cancelada.
    fetchMock.mockImplementationOnce(() => new Promise(() => undefined));
    const { result } = montar();
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(senal?.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(result.current).toEqual({ avisos: null, fallo: false });
  });

  it('al desmontar cancela y deja de consultar', async () => {
    let senal: AbortSignal | undefined;
    fetchMock.mockImplementation((_r: string, o: { signal: AbortSignal }) => {
      senal = o.signal;
      return new Promise(() => undefined);
    });
    const { unmount } = montar();
    await vaciar();
    unmount();
    expect(senal?.aborted).toBe(true);
    const n = fetchMock.mock.calls.length;
    act(() => {
      jest.advanceTimersByTime(INTERVALO_AVISOS_MS * 2);
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(fetchMock).toHaveBeenCalledTimes(n);
  });

  it('con avisosFijos no consulta, no escucha y no avisa', async () => {
    const fijos = avisosCon(1, 2);
    const { result } = montar('/admin', { avisosFijos: fijos });
    await vaciar();
    act(() => {
      jest.advanceTimersByTime(INTERVALO_AVISOS_MS * 2);
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(result.current).toEqual({ avisos: fijos, fallo: false });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(info).not.toHaveBeenCalled();
  });

  it('un useAdminToast inestable no dispara más consultas', async () => {
    toastMock.mockImplementation(() => ({ info: jest.fn() }));
    fetchMock.mockResolvedValue(avisosCon(1));
    const { rerender } = montar();
    await vaciar();
    rerender({ ruta: '/admin' });
    rerender({ ruta: '/admin' });
    rerender({ ruta: '/admin' });
    await vaciar();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('usa el toast.info del último render', async () => {
    const viejo = jest.fn();
    const nuevo = jest.fn();
    toastMock.mockReturnValue({ info: viejo });
    fetchMock.mockResolvedValueOnce(avisosCon(1)).mockResolvedValueOnce(avisosCon(1, 2));
    const { rerender } = montar();
    await vaciar();
    toastMock.mockReturnValue({ info: nuevo });
    rerender({ ruta: '/admin' });
    act(() => {
      window.dispatchEvent(new Event(EVENTO_ACTUALIZAR_AVISOS));
    });
    await vaciar();
    expect(viejo).not.toHaveBeenCalled();
    expect(nuevo).toHaveBeenCalledTimes(1);
  });
});
