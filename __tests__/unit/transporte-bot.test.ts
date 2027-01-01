/**
 * @jest-environment node
 */
import { lineaNdjson, type EventoBot, type Tarjeta } from '@/lib/bot/tarjetas';
import { ChatHttpError } from '@/lib/robot/chat/transporte';
import { CLAVE_SESION_BOT, crearTransporteBot, type EntornoBot } from '@/lib/robot/chat/transporteBot';

const ENTORNO: EntornoBot = { pathname: '/servicios', referrer: 'https://google.com/', idioma: 'es', dispositivo: 'mobile' };
const UUID_X = '3f0c2a52-6d1e-4b8a-9c57-0a1b2c3d4e5f';

function almacen(inicial: Record<string, string> = {}) {
  const datos = { ...inicial };
  return { datos, getItem: (k: string) => datos[k] ?? null, setItem: (k: string, v: string) => void (datos[k] = v) };
}

function respuesta(trozos: string[], status = 200): Response {
  const enc = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    start(c) {
      trozos.forEach((t) => c.enqueue(enc.encode(t)));
      c.close();
    },
  });
  return new Response(body, { status });
}

async function juntar(it: AsyncIterable<string | EventoBot>): Promise<Array<string | EventoBot>> {
  const out: Array<string | EventoBot> = [];
  for await (const t of it) out.push(t);
  return out;
}

const historial = [
  { rol: 'usuario' as const, texto: 'primero' },
  { rol: 'asistente' as const, texto: 'respuesta' },
  { rol: 'usuario' as const, texto: 'segundo' },
];

describe('crearTransporteBot', () => {
  it('hace POST con solo el último mensaje y el contexto, y entrega los trozos en orden', async () => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['Hola ', 'de nuevo']));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    const trozos = await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(trozos.join('')).toBe('Hola de nuevo');
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe('/api/bot/chat');
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body)).toEqual({
      sessionId: UUID_X,
      mensaje: 'segundo',
      pagina: '/servicios',
      referrer: 'https://google.com/',
      idioma: 'es',
      dispositivo: 'mobile',
    });
    expect(init.body).not.toContain('primero');
  });

  it('el sessionId se guarda y se reutiliza', async () => {
    const alm = almacen();
    const fetchFn = jest.fn().mockImplementation(async () => respuesta(['x']));
    let n = 0;
    const t = crearTransporteBot({ fetchFn, almacen: alm, entorno: () => ENTORNO, generarId: () => (n++ === 0 ? UUID_X : 'otro') });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(alm.datos[CLAVE_SESION_BOT]).toBe(UUID_X);
    expect(JSON.parse(fetchFn.mock.calls[1][1].body).sessionId).toBe(UUID_X);
  });

  it('reiniciarSesion rota el sessionId: el siguiente POST lleva otro y el almacén lo recuerda', async () => {
    const alm = almacen({ [CLAVE_SESION_BOT]: UUID_X });
    const fetchFn = jest.fn().mockImplementation(async () => respuesta(['x']));
    const NUEVO = '11111111-2222-4333-8444-555555555555';
    const t = crearTransporteBot({ fetchFn, almacen: alm, entorno: () => ENTORNO, generarId: () => NUEVO });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    t.reiniciarSesion?.();
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    const ids = fetchFn.mock.calls.map((c) => JSON.parse(c[1].body).sessionId);
    expect(ids[0]).toBe(UUID_X);
    expect(ids[1]).toBe(NUEVO);
    expect(ids[2]).toBe(NUEVO);
    expect(alm.datos[CLAVE_SESION_BOT]).toBe(NUEVO);
  });

  it('reiniciarSesion funciona aunque el almacén no se pueda escribir', async () => {
    const alm = { getItem: () => UUID_X, setItem: () => { throw new Error('lleno'); } };
    const fetchFn = jest.fn().mockImplementation(async () => respuesta(['x']));
    const t = crearTransporteBot({ fetchFn, almacen: alm, entorno: () => ENTORNO, generarId: () => 'nuevo-id' });
    t.reiniciarSesion?.();
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).sessionId).toBe('nuevo-id');
  });

  it('el idioma de la opción (locale de next-intl) manda sobre el del navegador', async () => {
    const fetchFn = jest.fn().mockImplementation(async () => respuesta(['x']));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ({ ...ENTORNO, idioma: 'es' }), generarId: () => UUID_X, idioma: 'en' });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).idioma).toBe('en');
  });

  it('reutiliza el sessionId que ya había en el almacén', async () => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['x']));
    const t = crearTransporteBot({ fetchFn, almacen: almacen({ [CLAVE_SESION_BOT]: UUID_X }), entorno: () => ENTORNO, generarId: () => 'no' });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(JSON.parse(fetchFn.mock.calls[0][1].body).sessionId).toBe(UUID_X);
  });

  it('sin almacén (modo privado) sigue funcionando con el id en memoria', async () => {
    const fetchFn = jest.fn().mockImplementation(async () => respuesta(['x']));
    const t = crearTransporteBot({ fetchFn, almacen: null, entorno: () => ENTORNO, generarId: () => UUID_X });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(JSON.parse(fetchFn.mock.calls[1][1].body).sessionId).toBe(UUID_X);
  });

  it.each([429, 500, 503, 403, 400])('un %s se lanza como ChatHttpError con su estado (la UI distingue límite de caída)', async (status) => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['no'], status));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    const error = await juntar(t.enviar(historial, { signal: new AbortController().signal })).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ChatHttpError);
    expect((error as ChatHttpError).status).toBe(status);
  });

  it.each([
    ['3', 3],
    ['0', 0],
    [null, null],
    ['mañana', null],
    ['-2', null],
    ['3.5', null],
  ])('Retry-After %p llega a la interfaz como %p (solo enteros de segundos)', async (cabecera, esperado) => {
    const res = new Response('Un momento.', { status: 429, headers: cabecera === null ? {} : { 'Retry-After': cabecera } });
    const fetchFn = jest.fn().mockResolvedValue(res);
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    const error = await juntar(t.enviar(historial, { signal: new AbortController().signal })).catch((e: unknown) => e);
    expect((error as ChatHttpError).reintentarEnS).toBe(esperado);
  });

  it('un fallo de red se propaga', async () => {
    const fetchFn = jest.fn().mockRejectedValue(new TypeError('fetch failed'));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    await expect(juntar(t.enviar(historial, { signal: new AbortController().signal }))).rejects.toThrow();
  });

  it('pasa el signal al fetch', async () => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['x']));
    const ctl = new AbortController();
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    await juntar(t.enviar(historial, { signal: ctl.signal }));
    expect(fetchFn.mock.calls[0][1].signal).toBe(ctl.signal);
  });

  it('sin mensaje del usuario lanza error', async () => {
    const t = crearTransporteBot({ fetchFn: jest.fn(), almacen: almacen(), entorno: () => ENTORNO });
    await expect(juntar(t.enviar([], { signal: new AbortController().signal }))).rejects.toThrow();
  });

  it('pide NDJSON y, como respaldo, texto plano', async () => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['x']));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    await juntar(t.enviar(historial, { signal: new AbortController().signal }));
    expect(fetchFn.mock.calls[0][1].headers.Accept).toBe('application/x-ndjson, text/plain;q=0.9');
  });

  describe('respuesta NDJSON', () => {
    const PROYECTO: Tarjeta = { tipo: 'proyecto', id: 'p1', titulo: 'Tienda', descripcion: 'Una tienda', demo: 'https://demo.example/tienda' };
    const enc = new TextEncoder();

    function ndjson(trozos: Uint8Array[], opciones: { rechazarAlFinal?: boolean } = {}): Response {
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          trozos.forEach((t) => c.enqueue(t));
          if (opciones.rechazarAlFinal) c.error(new TypeError('network error'));
          else c.close();
        },
      });
      return new Response(body, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
    }
    const crear = (res: Response) =>
      crearTransporteBot({ fetchFn: jest.fn().mockResolvedValue(res), almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    const leer = (res: Response) => juntar(crear(res).enviar(historial, { signal: new AbortController().signal }));

    const FLUJO: EventoBot[] = [
      { t: 'estado', clave: 'pensando' },
      { t: 'estado', clave: 'cotizando' },
      { t: 'texto', v: 'Cuesta ' },
      { t: 'texto', v: 'más: «sí», ñandú' },
      { t: 'tarjetas', v: [PROYECTO] },
      { t: 'fin', estado: 'ok' },
    ];
    const bytes = enc.encode(FLUJO.map(lineaNdjson).join(''));

    it('varias líneas en un solo trozo', async () => {
      expect(await leer(ndjson([bytes]))).toEqual([
        FLUJO[0], FLUJO[1], 'Cuesta ', 'más: «sí», ñandú', FLUJO[4], FLUJO[5],
      ]);
    });

    it('líneas partidas byte a byte (también dentro de un carácter multibyte)', async () => {
      const unoAUno = Array.from(bytes, (b) => Uint8Array.of(b));
      expect(await leer(ndjson(unoAUno))).toEqual([FLUJO[0], FLUJO[1], 'Cuesta ', 'más: «sí», ñandú', FLUJO[4], FLUJO[5]]);
    });

    it('la última línea sin salto final se procesa al cerrar', async () => {
      const sinSalto = enc.encode(FLUJO.map(lineaNdjson).join('').trimEnd());
      const r = await leer(ndjson([sinSalto]));
      expect(r[r.length - 1]).toEqual({ t: 'fin', estado: 'ok' });
    });

    it('ignora líneas basura, eventos desconocidos y tarjetas inválidas', async () => {
      const cuerpo = [
        'esto no es json\n',
        '{"t":"raro","v":1}\n',
        '\n',
        '{"t":"tarjetas","v":[{"tipo":"proyecto","id":"x"}]}\n',
        lineaNdjson({ t: 'texto', v: 'ok' }),
        lineaNdjson({ t: 'tarjetas', v: [PROYECTO, { tipo: 'otro' } as unknown as Tarjeta] }),
        lineaNdjson({ t: 'fin', estado: 'respaldo' }),
      ].join('');
      expect(await leer(ndjson([enc.encode(cuerpo)]))).toEqual([
        'ok',
        { t: 'tarjetas', v: [PROYECTO] },
        { t: 'fin', estado: 'respaldo' },
      ]);
    });

    it('un flujo que se cierra sin `fin` es un error', async () => {
      const sinFin = enc.encode(FLUJO.slice(0, 3).map(lineaNdjson).join(''));
      await expect(leer(ndjson([sinFin]))).rejects.toThrow();
    });

    it('un flujo que se rompe a mitad es un error', async () => {
      const parcial = enc.encode(FLUJO.slice(0, 3).map(lineaNdjson).join(''));
      await expect(leer(ndjson([parcial], { rechazarAlFinal: true }))).rejects.toThrow();
    });

    it('un `text/plain` se sigue leyendo como texto', async () => {
      const res = new Response('Hola {"t":"fin"}', { status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      expect((await leer(res)).join('')).toBe('Hola {"t":"fin"}');
    });
  });
});
