/**
 * @jest-environment node
 *
 * Contrato servidor <-> cliente del flujo NDJSON: el cuerpo que produce el `manejarChat` real lo lee el
 * `transporteBot` real, re-troceado de varias formas (byte a byte, trozos de 7 bytes, cortes dentro de un
 * carácter multibyte y a mitad de línea). El resultado debe ser idéntico en todos los troceos y coincidir con lo
 * que el servidor guardó.
 */
import { manejarChat } from '@/lib/bot/manejador';
import type { EventoBot } from '@/lib/bot/tarjetas';
import { crearTransporteBot, type EntornoBot } from '@/lib/robot/chat/transporteBot';

import { crearClienteFalso, crearDependencias, cuerpoValido, herramienta, peticion, texto } from '../helpers/bot';

const ENTORNO: EntornoBot = { pathname: '/servicios', referrer: '', idioma: 'es', dispositivo: 'desktop' };
const UUID_X = '3f0c2a52-6d1e-4b8a-9c57-0a1b2c3d4e5f';
const TEXTO = 'Aquí tiene la cotización y un trabajo de Omar: «tienda en línea» con envío rápido, ¿le sirve así?';

async function cuerpoDelServidor(): Promise<{ bytes: Uint8Array; repo: ReturnType<typeof crearDependencias>['repo'] }> {
  const cliente = crearClienteFalso([
    herramienta('cotizar', { servicio: 'landing', moneda: 'COP' }, 'tu_1'),
    herramienta('mostrar_proyectos', { proyecto: 'shopi' }, 'tu_2'),
    texto(TEXTO),
  ]);
  const dep = crearDependencias({ cliente });
  const r = await manejarChat(peticion(cuerpoValido('¿Cuánto vale una landing y qué han hecho?'), { ip: '198.51.100.77', accept: 'application/x-ndjson' }), dep);
  expect(r.headers.get('content-type')).toContain('application/x-ndjson');
  return { bytes: new Uint8Array(await r.arrayBuffer()), repo: dep.repo };
}

/** `Response` con los mismos bytes, partidos según `cortes` (tamaños sucesivos; el último se repite). */
function respuestaTroceada(bytes: Uint8Array, tamano: (i: number) => number, cerrarLimpio = true): Response {
  let pos = 0;
  let i = 0;
  const cuerpo = new ReadableStream<Uint8Array>({
    pull(c) {
      if (pos >= bytes.length) {
        if (cerrarLimpio) c.close();
        else c.error(new Error('flujo cortado'));
        return;
      }
      const fin = Math.min(bytes.length, pos + Math.max(1, tamano(i++)));
      c.enqueue(bytes.slice(pos, fin));
      pos = fin;
    },
  });
  return new Response(cuerpo, { status: 200, headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8' } });
}

async function leer(respuesta: Response): Promise<Array<string | EventoBot>> {
  const t = crearTransporteBot({ fetchFn: jest.fn().mockResolvedValue(respuesta), almacen: null, entorno: () => ENTORNO, generarId: () => UUID_X });
  const out: Array<string | EventoBot> = [];
  for await (const x of t.enviar([{ rol: 'usuario', texto: 'hola' }], { signal: new AbortController().signal })) out.push(x);
  return out;
}

/** Posiciones de corte dentro de «é» (2 bytes) y de «»» y a mitad de línea. */
function cortesInteligentes(bytes: Uint8Array): number[] {
  const texto = new TextDecoder().decode(bytes);
  const enc = new TextEncoder();
  const cortes: number[] = [];
  for (const marca of ['é', '»', '«', '¿']) {
    const car = texto.indexOf(marca);
    if (car >= 0) cortes.push(enc.encode(texto.slice(0, car)).length + 1);
  }
  cortes.push(Math.floor(bytes.length / 3));
  return cortes.sort((a, b) => a - b);
}

describe('contrato NDJSON: manejarChat -> transporteBot', () => {
  it('estados, texto, tarjetas y fin llegan idénticos con cualquier troceo y coinciden con lo guardado', async () => {
    const { bytes, repo } = await cuerpoDelServidor();
    const referencia = await leer(respuestaTroceada(bytes, () => bytes.length));

    const estados = referencia.filter((x): x is Extract<EventoBot, { t: 'estado' }> => typeof x !== 'string' && x.t === 'estado').map((e) => e.clave);
    expect(estados[0]).toBe('pensando');
    expect(estados).toEqual(expect.arrayContaining(['cotizando', 'proyectos']));
    const textoRecibido = referencia.filter((x): x is string => typeof x === 'string').join('');
    expect(textoRecibido).toBe(TEXTO);
    const tarjetas = referencia.find((x): x is Extract<EventoBot, { t: 'tarjetas' }> => typeof x !== 'string' && x.t === 'tarjetas');
    expect(tarjetas?.v.map((t) => t.tipo).sort()).toEqual(['cotizacion', 'proyecto']);
    expect(referencia.at(-1)).toEqual({ t: 'fin', estado: 'ok' });

    // Lo guardado en el repositorio coincide con lo que vio el cliente.
    const guardado = repo.mensajes[repo.mensajes.length - 1];
    expect(guardado.role).toBe('assistant');
    expect(guardado.content).toBe(textoRecibido);
    expect(guardado.tarjetas).toEqual(tarjetas?.v);

    // Troceos: byte a byte, 7 bytes, y cortes dentro de multibyte / a mitad de línea.
    const cortes = cortesInteligentes(bytes);
    const variantes: Array<[string, () => Response]> = [
      ['byte a byte', () => respuestaTroceada(bytes, () => 1)],
      ['7 bytes', () => respuestaTroceada(bytes, () => 7)],
      [
        'cortes dentro de multibyte y a mitad de línea',
        () => {
          let previo = 0;
          const tamanos = cortes.map((c) => {
            const t = c - previo;
            previo = c;
            return t;
          });
          return respuestaTroceada(bytes, (i) => (i < tamanos.length ? tamanos[i]! : bytes.length));
        },
      ],
    ];
    for (const [nombre, crear] of variantes) {
      const obtenido = await leer(crear());
      expect({ nombre, obtenido }).toEqual({ nombre, obtenido: referencia });
    }
  });

  it('el flujo cortado antes de «fin» hace lanzar al transporte (cuerpo cerrado limpio y lector que rechaza)', async () => {
    const { bytes } = await cuerpoDelServidor();
    const texto = new TextDecoder().decode(bytes);
    const sinFin = new TextEncoder().encode(texto.slice(0, texto.lastIndexOf('{"t":"fin"')));
    expect(sinFin.length).toBeLessThan(bytes.length);
    await expect(leer(respuestaTroceada(sinFin, () => 9))).rejects.toThrow();
    await expect(leer(respuestaTroceada(sinFin, () => 9, false))).rejects.toThrow();
  });
});
