/**
 * @jest-environment jsdom
 */
/**
 * Falla 2 (segunda ronda), lado del cliente: cuando el servidor cerraba la conversación por cupo (429 definitivo)
 * y el visitante recargaba, quedaba su mensaje solo, sin respuesta y sin la salida a WhatsApp. Ahora el aviso de
 * límite se recuerda en la sesión del navegador junto al historial y vuelve con él.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { useRobotChat } from '@/components/robot/chat/useRobotChat';
import { chatInicial, chatReducer } from '@/lib/robot/chat/chatReducer';
import {
  CLAVE_LIMITE,
  borrarHistorial,
  cargarLimite,
  guardarLimite,
  type AlmacenChat,
} from '@/lib/robot/chat/persistencia';
import { ChatHttpError } from '@/lib/robot/chat/transporte';
import type { ChatTransport } from '@/lib/robot/chat/types';

jest.mock('@vercel/analytics', () => ({ track: jest.fn() }));

function almacenMemoria(): AlmacenChat & { datos: Map<string, string> } {
  const datos = new Map<string, string>();
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
}

/** El servidor responde 429 sin Retry-After: cupo agotado, la salida es WhatsApp. */
const sinCupo: ChatTransport = {
  enviar() {
    return (async function* () {
      throw new ChatHttpError(429, null);
    })();
  },
};

const respondeHola: ChatTransport = {
  enviar() {
    return (async function* () {
      yield 'Hola.';
    })();
  },
};

describe('marca de límite en la sesión del navegador', () => {
  it('guardar, leer y borrar', () => {
    const a = almacenMemoria();
    expect(cargarLimite(a)).toBe(false);
    guardarLimite(true, a);
    expect(a.datos.get(CLAVE_LIMITE)).toBeDefined();
    expect(cargarLimite(a)).toBe(true);
    guardarLimite(false, a);
    expect(cargarLimite(a)).toBe(false);
    guardarLimite(true, a);
    borrarHistorial(a);
    expect(cargarLimite(a)).toBe(false);
  });

  it('un valor manipulado no cuenta como límite', () => {
    const a = almacenMemoria();
    a.datos.set(CLAVE_LIMITE, 'cualquier cosa');
    expect(cargarLimite(a)).toBe(false);
    expect(cargarLimite(null)).toBe(false);
  });

  it('hidratar con límite deja el chat en el error de límite', () => {
    const msgs = [{ id: 'u', rol: 'usuario', texto: 'hola', estado: 'ok' }] as const;
    const s = chatReducer(chatInicial(), { tipo: 'hidratar', mensajes: msgs, error: 'limite' });
    expect(s).toMatchObject({ estado: 'error', error: 'limite' });
    expect(s.mensajes).toHaveLength(1);
  });
});

describe('recargar tras el límite', () => {
  it('el mensaje del visitante vuelve con el aviso de límite, no huérfano', async () => {
    const almacen = almacenMemoria();
    const primera = renderHook(() => useRobotChat({ transporte: sinCupo, robot: null, almacen }));
    act(() => {
      primera.result.current.enviar('Quiero una tienda');
    });
    await waitFor(() => expect(primera.result.current.error).toBe('limite'));
    primera.unmount();

    // Recarga: mismo almacén, hook nuevo.
    const segunda = renderHook(() => useRobotChat({ transporte: sinCupo, robot: null, almacen }));
    await waitFor(() => expect(segunda.result.current.mensajes).toHaveLength(1));
    expect(segunda.result.current.mensajes[0]).toMatchObject({ rol: 'usuario', texto: 'Quiero una tienda' });
    expect(segunda.result.current.estado).toBe('error');
    expect(segunda.result.current.error).toBe('limite');
  });

  it('una respuesta que llega después borra la marca: la recarga no muestra un límite viejo', async () => {
    const almacen = almacenMemoria();
    guardarLimite(true, almacen);
    const h = renderHook(() => useRobotChat({ transporte: respondeHola, robot: null, almacen }));
    await waitFor(() => expect(h.result.current.error).toBe('limite'));
    act(() => {
      h.result.current.enviar('hola otra vez');
    });
    await waitFor(() => expect(h.result.current.estado).toBe('inactivo'));
    expect(cargarLimite(almacen)).toBe(false);
  });

  it('limpiar la conversación borra la marca', async () => {
    const almacen = almacenMemoria();
    guardarLimite(true, almacen);
    const h = renderHook(() => useRobotChat({ transporte: sinCupo, robot: null, almacen }));
    await waitFor(() => expect(h.result.current.error).toBe('limite'));
    act(() => h.result.current.limpiar());
    expect(cargarLimite(almacen)).toBe(false);
    expect(h.result.current.error).toBeNull();
  });
});
