/**
 * @jest-environment node
 */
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

async function juntar(it: AsyncIterable<string>): Promise<string[]> {
  const out: string[] = [];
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

  it.each([429, 500, 503, 403, 400])('un %s se lanza como error', async (status) => {
    const fetchFn = jest.fn().mockResolvedValue(respuesta(['no'], status));
    const t = crearTransporteBot({ fetchFn, almacen: almacen(), entorno: () => ENTORNO, generarId: () => UUID_X });
    await expect(juntar(t.enviar(historial, { signal: new AbortController().signal }))).rejects.toThrow();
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
});
