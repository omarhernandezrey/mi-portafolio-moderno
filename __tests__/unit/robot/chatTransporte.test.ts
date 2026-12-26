import type { EventoBot } from '@/lib/bot/tarjetas';
import { crearEchoTransport, trocear } from '@/components/robot/lab/echoTransport';
import { ChatCanceladoError, ChatTimeoutError, TIMEOUT_TRANSPORTE_MS, consumirTransporte } from '@/lib/robot/chat/transporte';
import type { ChatTransport } from '@/lib/robot/chat/types';

async function juntar(it: AsyncIterable<string | EventoBot>): Promise<Array<string | EventoBot>> {
  const r: Array<string | EventoBot> = [];
  for await (const x of it) r.push(x);
  return r;
}

const colgado: ChatTransport = {
  // Ignora a propósito el signal: el timeout y la cancelación deben cortar igualmente.
  enviar: () => ({ [Symbol.asyncIterator]: () => ({ next: () => new Promise<never>(() => undefined) }) }),
};

describe('consumirTransporte', () => {
  afterEach(() => jest.useRealTimers());

  it('entrega los trozos en orden', async () => {
    const t: ChatTransport = {
      async *enviar() {
        yield 'a';
        yield 'b';
      },
    };
    expect(await juntar(consumirTransporte(t, [], { signal: new AbortController().signal }))).toEqual(['a', 'b']);
  });

  it('pasa el historial al transporte', async () => {
    const enviar = jest.fn(async function* () {
      yield 'x';
    });
    const h = [{ rol: 'usuario', texto: 'hola' }] as const;
    await juntar(consumirTransporte({ enviar }, h, { signal: new AbortController().signal }));
    expect(enviar.mock.calls[0]![0]).toEqual(h);
  });

  it('el timeout por defecto es de 20 s', () => {
    expect(TIMEOUT_TRANSPORTE_MS).toBe(20_000);
  });

  it('expira a los 20 s sin respuesta aunque el transporte ignore el signal', async () => {
    jest.useFakeTimers();
    const p = juntar(consumirTransporte(colgado, [], { signal: new AbortController().signal }));
    const asercion = expect(p).rejects.toBeInstanceOf(ChatTimeoutError);
    await jest.advanceTimersByTimeAsync(TIMEOUT_TRANSPORTE_MS - 1);
    await jest.advanceTimersByTimeAsync(2);
    await asercion;
  });

  it('el timeout se reinicia con cada trozo (inactividad, no duración total)', async () => {
    jest.useFakeTimers();
    const lento: ChatTransport = {
      async *enviar() {
        for (const x of ['a', 'b', 'c']) {
          await new Promise((r) => setTimeout(r, 15_000));
          yield x;
        }
      },
    };
    const p = juntar(consumirTransporte(lento, [], { signal: new AbortController().signal }));
    await jest.advanceTimersByTimeAsync(46_000);
    expect(await p).toEqual(['a', 'b', 'c']);
  });

  it('deja pasar los eventos junto a los trozos y también reinician el temporizador', async () => {
    jest.useFakeTimers();
    const estado: EventoBot = { t: 'estado', clave: 'cotizando' };
    const fin: EventoBot = { t: 'fin', estado: 'ok' };
    const t: ChatTransport = {
      async *enviar() {
        for (const x of [estado, 'a', fin] as const) {
          await new Promise((r) => setTimeout(r, 15_000));
          yield x;
        }
      },
    };
    const p = juntar(consumirTransporte(t, [], { signal: new AbortController().signal }));
    await jest.advanceTimersByTimeAsync(46_000);
    expect(await p).toEqual([estado, 'a', fin]);
  });

  it('el AbortSignal del usuario cancela (y se propaga al transporte)', async () => {
    const ctl = new AbortController();
    let recibida: AbortSignal | undefined;
    const t: ChatTransport = {
      enviar: (_h, { signal }) => {
        recibida = signal;
        return colgado.enviar([], { signal });
      },
    };
    const p = juntar(consumirTransporte(t, [], { signal: ctl.signal }));
    const asercion = expect(p).rejects.toBeInstanceOf(ChatCanceladoError);
    ctl.abort();
    await asercion;
    expect(recibida?.aborted).toBe(true);
  });

  it('con la señal ya abortada ni siquiera llama al transporte', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const enviar = jest.fn();
    await expect(juntar(consumirTransporte({ enviar }, [], { signal: ctl.signal }))).rejects.toBeInstanceOf(ChatCanceladoError);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('un error del transporte se propaga tal cual', async () => {
    const t: ChatTransport = {
      // eslint-disable-next-line require-yield
      async *enviar() {
        throw new Error('boom');
      },
    };
    await expect(juntar(consumirTransporte(t, [], { signal: new AbortController().signal }))).rejects.toThrow('boom');
  });
});

describe('echoTransport (desarrollo)', () => {
  const sig = () => new AbortController().signal;

  it('está marcado como de desarrollo y avisa de que es un eco sin conexión', async () => {
    const t = crearEchoTransport({ retardoMs: 0 });
    expect(t.desarrollo).toBe(true);
    const partes = await juntar(t.enviar([{ rol: 'usuario', texto: 'ping' }], { signal: sig() }));
    expect(partes.length).toBeGreaterThan(1);
    const todo = partes.join('');
    expect(todo).toContain('eco sin conexión');
    expect(todo).toContain('ping');
  });

  it('eco del último mensaje del usuario', async () => {
    const t = crearEchoTransport({ retardoMs: 0 });
    const r = (await juntar(t.enviar([{ rol: 'usuario', texto: 'uno' }, { rol: 'asistente', texto: 'x' }, { rol: 'usuario', texto: 'dos' }], { signal: sig() }))).join('');
    expect(r).toContain('"dos"');
  });

  it('respeta el signal', async () => {
    const ctl = new AbortController();
    const t = crearEchoTransport({ retardoMs: 5 });
    const it = t.enviar([{ rol: 'usuario', texto: 'hola' }], { signal: ctl.signal })[Symbol.asyncIterator]();
    await it.next();
    ctl.abort();
    await expect(it.next()).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('trocear no pierde texto', () => {
    const texto = 'una frase larga con varias palabras para trocear bien';
    expect(trocear(texto, 10).join('')).toBe(texto);
  });
});
