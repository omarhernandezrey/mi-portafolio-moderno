/**
 * Ruta del chat del bot: Origin, validación, límites que NO guardan, respaldo
 * que SÍ guarda, cabecera X-Bot-Estado. Repositorio en memoria, sin red.
 */
import { manejarChat } from '@/lib/bot/manejador';
import { TEXTO_RESPALDO } from '@/lib/bot/respaldo';

import {
  UUID_A,
  crearClienteFalso,
  crearDependencias,
  cuerpoValido,
  peticion,
  texto,
} from '../helpers/bot';

// El freno en memoria no debe interferir: cada prueba usa su propia IP.
let n = 0;
const ipNueva = () => `198.51.100.${++n}`;

describe('POST /api/bot/chat (manejador)', () => {
  it('Origin ajeno o ausente: 403 y no guarda nada', async () => {
    const dep = crearDependencias();
    expect((await manejarChat(peticion(cuerpoValido('hola'), { origen: 'https://malo.example', ip: ipNueva() }), dep)).status).toBe(403);
    expect((await manejarChat(peticion(cuerpoValido('hola'), { origen: null, ip: ipNueva() }), dep)).status).toBe(403);
    expect(dep.repo.conversaciones).toHaveLength(0);
  });

  it('vista previa de Vercel: acepta su propio host y sigue rechazando los ajenos', async () => {
    const PREVIA = 'mi-portafolio-moderno-abc123.vercel.app';
    const previa = crearDependencias({ config: { esVistaPrevia: true } });
    const propio = await manejarChat(peticion(cuerpoValido('hola'), { origen: `https://${PREVIA}`, host: PREVIA, ip: ipNueva() }), previa);
    expect(propio.status).toBe(200);
    const ajeno = await manejarChat(peticion(cuerpoValido('hola'), { origen: 'https://malo.example', host: PREVIA, ip: ipNueva() }), previa);
    expect(ajeno.status).toBe(403);
    // En producción el mismo host de vista previa no basta.
    const prod = crearDependencias();
    const enProd = await manejarChat(peticion(cuerpoValido('hola'), { origen: `https://${PREVIA}`, host: PREVIA, ip: ipNueva() }), prod);
    expect(enProd.status).toBe(403);
  });

  it.each([
    ['JSON roto', '{no'],
    ['sin sessionId', { mensaje: 'hola', idioma: 'es', dispositivo: 'mobile' }],
    ['sessionId no uuid', cuerpoValido('hola', { sessionId: 'abc' })],
    ['mensaje vacío', cuerpoValido('   ')],
    ['mensaje larguísimo', cuerpoValido('x'.repeat(1001))],
    ['idioma raro', cuerpoValido('hola', { idioma: 'fr' })],
    ['dispositivo raro', cuerpoValido('hola', { dispositivo: 'tv' })],
  ])('cuerpo inválido (%s): 400', async (_n, cuerpo) => {
    const dep = crearDependencias();
    const r = await manejarChat(peticion(cuerpo, { ip: ipNueva() }), dep);
    expect(r.status).toBe(400);
    expect(dep.repo.conversaciones).toHaveLength(0);
  });

  it('caso normal: 200, texto plano, X-Bot-Estado ok, y guarda los dos mensajes con su costo', async () => {
    const cliente = crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(r.headers.get('x-bot-estado')).toBe('ok');
    expect(await r.text()).toBe('Hola, ¿qué negocio tiene?');
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(dep.repo.mensajes[1].costUsd).toBeGreaterThan(0);
    expect(dep.repo.conversaciones[0].costUsd).toBeGreaterThan(0);
  });

  it('el costo y el model guardados son los del modelo que respondió, no los de Haiku', async () => {
    const uso = { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 2000, cache_read_input_tokens: 10000 };
    const cliente = crearClienteFalso([{ ...texto('Hola, ¿qué negocio tiene?'), model: 'claude-opus-5-5', uso }]);
    const dep = crearDependencias({ cliente });
    await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(dep.repo.mensajes[1].model).toBe('claude-opus-5-5');
    expect(dep.repo.mensajes[1].costUsd).toBe(0.026);
    expect(dep.repo.conversaciones[0].costUsd).toBe(0.026);
  });

  it('el texto sale en trozos de unas 4 palabras', async () => {
    const cliente = crearClienteFalso([texto('uno dos tres cuatro cinco seis siete ocho nueve')]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    const lector = r.body!.getReader();
    const trozos: string[] = [];
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      trozos.push(new TextDecoder().decode(value));
    }
    expect(trozos).toEqual(['uno dos tres cuatro ', 'cinco seis siete ocho ', 'nueve']);
  });

  it('bot apagado: respaldo, cabecera respaldo y el mensaje del cliente SÍ se guarda', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([]), config: { habilitado: false } });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(await r.text()).toBe(TEXTO_RESPALDO);
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  describe('interruptor del admin', () => {
    it('ajuste apagado: respaldo, aviso con respaldo apagado y sin llamar al modelo', async () => {
      const cliente = crearClienteFalso([texto('no debe usarse')]);
      const dep = crearDependencias({ cliente, interruptorAdmin: async () => false });
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      expect(r.headers.get('x-bot-estado')).toBe('respaldo');
      expect(await r.text()).toBe(TEXTO_RESPALDO);
      expect(cliente.llamadas).toHaveLength(0);
      expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
      expect(dep.avisosDatos.find((a) => a.evento === 'conversacion_nueva')?.datos.respaldo).toBe('apagado');
    });

    it('ajuste encendido: el bot responde', async () => {
      const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola')]), interruptorAdmin: async () => true });
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      expect(r.headers.get('x-bot-estado')).toBe('ok');
    });

    it('la lectura del ajuste lanza: se trata como apagado (respaldo), sin 500', async () => {
      const cliente = crearClienteFalso([texto('no debe usarse')]);
      const dep = crearDependencias({
        cliente,
        interruptorAdmin: async () => {
          throw new Error('base caída');
        },
      });
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      expect(r.status).toBe(200);
      expect(r.headers.get('x-bot-estado')).toBe('respaldo');
      expect(cliente.llamadas).toHaveLength(0);
      expect(dep.repo.mensajes).toHaveLength(2);
    });

    it('variable de entorno apagada: respaldo sin consultar el ajuste ni llamar al modelo', async () => {
      const cliente = crearClienteFalso([texto('no debe usarse')]);
      const interruptorAdmin = jest.fn(async () => true);
      const dep = crearDependencias({ cliente, config: { habilitado: false }, interruptorAdmin });
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      expect(r.headers.get('x-bot-estado')).toBe('respaldo');
      expect(interruptorAdmin).not.toHaveBeenCalled();
      expect(cliente.llamadas).toHaveLength(0);
    });

    it('se lee en cada petición: apagarlo surte efecto en la siguiente', async () => {
      let encendido = true;
      const dep = crearDependencias({
        cliente: crearClienteFalso([texto('uno'), texto('dos')]),
        interruptorAdmin: async () => encendido,
      });
      const r1 = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      expect(r1.headers.get('x-bot-estado')).toBe('ok');
      encendido = false;
      dep.ahora = () => new Date(dep.repo.reloj() + 60_000);
      const r2 = await manejarChat(peticion(cuerpoValido('Otra'), { ip: ipNueva() }), dep);
      expect(r2.headers.get('x-bot-estado')).toBe('respaldo');
    });
  });

  it('sin clave de API (cliente nulo): respaldo guardando', async () => {
    const dep = crearDependencias({ cliente: null });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(dep.repo.mensajes).toHaveLength(2);
  });

  it('tope de gasto alcanzado: respaldo sin llamar al modelo', async () => {
    const cliente = crearClienteFalso([texto('no debe usarse')]);
    const dep = crearDependencias({ cliente });
    dep.repo.gastoExtraUsd = 5;
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(cliente.llamadas).toHaveLength(0);
    expect(dep.repo.mensajes).toHaveLength(2);
  });

  it('API caída: respaldo y el mensaje queda guardado', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([{ error: new Error('red') }]) });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(await r.text()).toBe(TEXTO_RESPALDO);
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
  });

  it('producción sin secreto de IP: respaldo y no guarda nada', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('x')]), config: { ipSecret: '' } });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(dep.repo.mensajes).toHaveLength(0);
  });

  it('segundo mensaje antes de 3 s: 429 y NO se guarda', async () => {
    const cliente = crearClienteFalso([texto('uno'), texto('dos')]);
    const dep = crearDependencias({ cliente });
    const ip = ipNueva();
    await manejarChat(peticion(cuerpoValido('Hola'), { ip }), dep);
    const antes = dep.repo.mensajes.length;
    const r = await manejarChat(peticion(cuerpoValido('otra vez'), { ip }), dep);
    expect(r.status).toBe(429);
    // Pasajero: dice cuándo reintentar, y la interfaz lo ofrece en vez de dar la conversación por cerrada.
    expect(r.headers.get('retry-after')).toBe('3');
    expect(dep.repo.mensajes).toHaveLength(antes);
  });

  it('cuarta conversación de la misma IP en 24 h: 429 sin crearla', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('a'), texto('b'), texto('c')]) });
    const ip = ipNueva();
    for (let i = 0; i < 3; i++) {
      const sessionId = `00000000-0000-4000-8000-00000000010${i}`;
      expect((await manejarChat(peticion(cuerpoValido('Hola', { sessionId }), { ip }), dep)).status).toBe(200);
    }
    const r = await manejarChat(peticion(cuerpoValido('Hola', { sessionId: UUID_A }), { ip }), dep);
    expect(r.status).toBe(429);
    // Definitivo por 24 h: sin Retry-After, la salida es WhatsApp.
    expect(r.headers.get('retry-after')).toBeNull();
    expect(dep.repo.conversaciones).toHaveLength(3);
  });

  it('una conversación de otra variante: 409', async () => {
    const dep = crearDependencias();
    const { conversacion: conv } = await dep.repo.crear({ sessionId: UUID_A, idioma: 'es', startPage: '/', referrer: null, device: 'mobile', ipHash: null });
    dep.repo.conversaciones.find((c) => c.id === conv.id)!.variante = 'A';
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.status).toBe(409);
  });

  it('un error inesperado devuelve 500 genérico', async () => {
    const dep = crearDependencias();
    dep.repo.buscarPorSession = async () => {
      throw new Error('secreto interno');
    };
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.status).toBe(500);
    expect(await r.text()).not.toContain('secreto');
  });
});

describe('POST /api/bot/chat: correcciones de la revisión', () => {
  it('content-length mayor al tope: 413 sin leer el cuerpo', async () => {
    const dep = crearDependencias();
    const req = new Request('https://omarhernandezrey.com/api/bot/chat', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'https://omarhernandezrey.com', 'x-real-ip': ipNueva(), 'content-length': '9000' },
      body: JSON.stringify(cuerpoValido('hola')),
    });
    const leer = jest.spyOn(req, 'text');
    const r = await manejarChat(req, dep);
    expect(r.status).toBe(413);
    expect(leer).not.toHaveBeenCalled();
    expect(dep.repo.conversaciones).toHaveLength(0);
  });

  it('cuerpo grande sin content-length fiable: 413 también tras leerlo', async () => {
    const dep = crearDependencias();
    const r = await manejarChat(peticion(cuerpoValido('hola', { relleno: 'x'.repeat(9000) }), { ip: ipNueva() }), dep);
    expect(r.status).toBe(413);
  });

  it('si el gasto no se pudo sumar completo (Infinity), responde el respaldo', async () => {
    const cliente = crearClienteFalso([texto('no debe llamarse')]);
    const dep = crearDependencias({ cliente });
    dep.repo.gastoExtraUsd = Number.POSITIVE_INFINITY;
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    expect(r.headers.get('x-bot-estado')).toBe('respaldo');
    expect(cliente.llamadas).toHaveLength(0);
  });

  it('la ruta declara maxDuration = 30', async () => {
    const ruta = await import('@/app/api/bot/chat/route');
    expect(ruta.maxDuration).toBe(30);
  });
});
