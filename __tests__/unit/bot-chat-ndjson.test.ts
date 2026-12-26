/**
 * Ruta del chat del bot, modo NDJSON (`Accept: application/x-ndjson`) y línea `titulo: demo` del modo texto.
 * Repositorio en memoria, sin red. Lo que no cambia (texto plano) lo cubre `bot-chat-route.test.ts`.
 *
 * Lo central: que el visitante cierre la pestaña a mitad de turno NO pierde nada. El turno termina y se
 * guarda igual (mensaje del asistente con sus tarjetas, uso sumado, contacto y su aviso).
 */
import { AVISO_AUTORIZACION } from '@/data/bot-ventas';
import { manejarChat } from '@/lib/bot/manejador';
import { TEXTO_RESPALDO } from '@/lib/bot/respaldo';
import { leerLineaNdjson, TIPO_NDJSON, type EventoBot } from '@/lib/bot/tarjetas';

import {
  UUID_A,
  crearClienteFalso,
  crearDependencias,
  cuerpoValido,
  herramienta,
  nuevaConversacion,
  peticion,
  texto,
} from '../helpers/bot';

let n = 0;
const ipNueva = () => `198.51.101.${++n}`;
const NDJSON = { accept: `${TIPO_NDJSON}, text/plain;q=0.5` };

async function leerTodo(r: Response): Promise<string> {
  return r.text();
}

function eventos(cuerpo: string): EventoBot[] {
  return cuerpo
    .split('\n')
    .filter((l) => l.trim() !== '')
    .map((l) => {
      const e = leerLineaNdjson(l);
      if (!e) throw new Error(`línea que no es un evento: ${l}`);
      return e;
    });
}

const textoDe = (es: EventoBot[]) => es.flatMap((e) => (e.t === 'texto' ? [e.v] : [])).join('');

describe('manejador: flujo NDJSON', () => {
  it('responde 200 con application/x-ndjson y sin caché, sin X-Bot-Estado', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]) });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
    expect(r.status).toBe(200);
    expect(r.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    expect(r.headers.get('cache-control')).toContain('no-store');
    expect(r.headers.get('x-content-type-options')).toBe('nosniff');
    await leerTodo(r);
  });

  it('orden: pensando primero, estados por herramienta, texto, tarjetas y fin; el texto concatenado es el completo', async () => {
    const cliente = crearClienteFalso([
      herramienta('mostrar_proyectos', { proyecto: 'shopi' }),
      texto('Mire este trabajo de Omar, uno dos tres cuatro cinco seis siete.'),
    ]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('Muéstreme algo'), { ip: ipNueva(), ...NDJSON }), dep);
    const es = eventos(await leerTodo(r));

    expect(es[0]).toEqual({ t: 'estado', clave: 'pensando' });
    expect(es.filter((e) => e.t === 'estado').map((e) => (e as { clave: string }).clave)).toEqual([
      'pensando',
      'proyectos',
      'escribiendo',
    ]);
    const tipos = es.map((e) => e.t);
    // Ningún texto antes de que el turno termine: los estados van todos delante.
    expect(tipos.indexOf('texto')).toBeGreaterThan(tipos.lastIndexOf('estado'));
    expect(tipos.at(-1)).toBe('fin');
    expect(tipos.at(-2)).toBe('tarjetas');
    expect(tipos.filter((t) => t === 'tarjetas')).toHaveLength(1);
    expect(tipos.filter((t) => t === 'fin')).toHaveLength(1);
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'ok' });

    expect(textoDe(es)).toBe('Mire este trabajo de Omar, uno dos tres cuatro cinco seis siete.');
    const tarjetas = es.find((e) => e.t === 'tarjetas');
    expect(tarjetas && tarjetas.t === 'tarjetas' && tarjetas.v.map((t) => t.tipo)).toEqual(['proyecto']);
  });

  it('sin tarjetas no hay evento tarjetas; los trozos de texto son los de trocear', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('uno dos tres cuatro cinco seis siete ocho nueve')]) });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
    const es = eventos(await leerTodo(r));
    expect(es.some((e) => e.t === 'tarjetas')).toBe(false);
    expect(es.filter((e) => e.t === 'texto').map((e) => (e as { v: string }).v)).toEqual([
      'uno dos tres cuatro ',
      'cinco seis siete ocho ',
      'nueve',
    ]);
  });

  it('la cotización lleva su tarjeta en NDJSON y se guarda con el mensaje', async () => {
    const cliente = crearClienteFalso([herramienta('cotizar', { servicio: 'landing', moneda: 'COP' }), texto('Esa página sale desde su precio de lista.')]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('¿Cuánto vale una landing?'), { ip: ipNueva(), ...NDJSON }), dep);
    const es = eventos(await leerTodo(r));
    const t = es.find((e) => e.t === 'tarjetas');
    expect(t && t.t === 'tarjetas' && t.v.map((x) => x.tipo)).toEqual(['cotizacion']);
    expect(dep.repo.mensajes[1].tarjetas?.map((x) => x.tipo)).toEqual(['cotizacion']);
  });

  it('guarda el mensaje del asistente con el texto del turno y sus tarjetas, y suma el uso', async () => {
    const cliente = crearClienteFalso([herramienta('mostrar_proyectos', { proyecto: 'shopi' }), texto('Mire este trabajo.')]);
    const dep = crearDependencias({ cliente });
    await leerTodo(await manejarChat(peticion(cuerpoValido('Muéstreme algo'), { ip: ipNueva(), ...NDJSON }), dep));
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(dep.repo.mensajes[1].content).toBe('Mire este trabajo.');
    expect(dep.repo.mensajes[1].tarjetas).toHaveLength(1);
    expect(dep.repo.mensajes[1].tarjetas?.[0].tipo).toBe('proyecto');
    expect(dep.repo.conversaciones[0].costUsd).toBeGreaterThan(0);
  });

  it('bot apagado: pensando, texto de respaldo, fin respaldo, sin tarjetas, y el respaldo se guarda', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([]), config: { habilitado: false } });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
    const es = eventos(await leerTodo(r));
    expect(textoDe(es)).toBe(TEXTO_RESPALDO);
    expect(es.some((e) => e.t === 'tarjetas')).toBe(false);
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'respaldo' });
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
    expect(dep.repo.mensajes[1].content).toBe(TEXTO_RESPALDO);
  });

  it('tope de gasto alcanzado: respaldo, sin llamar al modelo', async () => {
    const cliente = crearClienteFalso([texto('no debe usarse')]);
    const dep = crearDependencias({ cliente });
    dep.repo.gastoExtraUsd = 1000;
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
    const es = eventos(await leerTodo(r));
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'respaldo' });
    expect(textoDe(es)).toBe(TEXTO_RESPALDO);
    expect(cliente.llamadas).toHaveLength(0);
  });

  it('producción sin secreto de IP: respaldo por el flujo y no se guarda nada', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([]), config: { ipSecret: '' } });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
    expect(r.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
    const es = eventos(await leerTodo(r));
    expect(textoDe(es)).toBe(TEXTO_RESPALDO);
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'respaldo' });
    expect(dep.repo.mensajes).toHaveLength(0);
  });

  it('el modelo falla: el turno cae en respaldo y el flujo termina con fin respaldo', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([{ error: new Error('caído') }]) });
    const es = eventos(await leerTodo(await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep)));
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'respaldo' });
  });

  it('un error dentro del flujo: console.error solo con el nombre y el flujo falla (el cliente lo ve como error de red)', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola')]), conMantenerVivo: true });
    const original = dep.repo.guardarMensaje.bind(dep.repo);
    dep.repo.guardarMensaje = async (m) => {
      if (m.role === 'assistant') throw new RangeError('secreto interno');
      return original(m);
    };
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
      await expect(leerTodo(r)).rejects.toBeDefined();
      await Promise.all(dep.tareas);
      const mensajes = error.mock.calls.map((c) => String(c[0]));
      expect(mensajes.some((m) => m.includes('RangeError'))).toBe(true);
      expect(mensajes.join('\n')).not.toContain('secreto');
    } finally {
      error.mockRestore();
    }
  });

  it('sin mantenerVivo el trabajo sigue igual (pruebas, arnés)', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola')]) });
    expect('mantenerVivo' in dep).toBe(false);
    const es = eventos(await leerTodo(await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep)));
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'ok' });
  });

  it('si mantenerVivo lanza (no hay contexto de petición), se responde igual y el turno termina y se guarda', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola')]) });
    dep.mantenerVivo = () => {
      throw new RangeError('secreto interno');
    };
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
      expect(r.status).toBe(200);
      expect(r.headers.get('content-type')).toBe('application/x-ndjson; charset=utf-8');
      const es = eventos(await leerTodo(r));
      expect(es.at(-1)).toEqual({ t: 'fin', estado: 'ok' });
      expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
      const mensajes = aviso.mock.calls.map((c) => String(c[0])).join('\n');
      expect(mensajes).toContain('RangeError');
      expect(mensajes).not.toContain('secreto');
    } finally {
      aviso.mockRestore();
    }
  });

  it('un Accept que no pide NDJSON sigue en texto plano', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola')]) });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), accept: 'application/json, */*' }), dep);
    expect(r.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    expect(r.headers.get('x-bot-estado')).toBe('ok');
  });

  it('el mensaje del visitante y la lectura del interruptor van juntos, y el del asistente va después', async () => {
    const orden: string[] = [];
    const cliente = crearClienteFalso([texto('Hola')]);
    const dep = crearDependencias({
      cliente,
      interruptorAdmin: async () => {
        orden.push('interruptor');
        return true;
      },
    });
    const original = dep.repo.guardarMensaje.bind(dep.repo);
    dep.repo.guardarMensaje = async (m) => {
      orden.push(`guardar:${m.role}`);
      return original(m);
    };
    await leerTodo(await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep));
    expect(orden.slice(0, 2).sort()).toEqual(['guardar:user', 'interruptor']);
    expect(orden[2]).toBe('guardar:assistant');
  });
});

describe('manejador: errores previos al flujo (con Accept NDJSON responden como siempre, en text/plain)', () => {
  const comprobar = (r: Response, status: number) => {
    expect(r.status).toBe(status);
    expect(r.headers.get('content-type')).toBe('text/plain; charset=utf-8');
  };

  it('403 de origen', async () => {
    const dep = crearDependencias();
    comprobar(await manejarChat(peticion(cuerpoValido('hola'), { origen: 'https://malo.example', ip: ipNueva(), ...NDJSON }), dep), 403);
    expect(dep.repo.conversaciones).toHaveLength(0);
  });

  it('413 por tamaño', async () => {
    const dep = crearDependencias();
    comprobar(await manejarChat(peticion(cuerpoValido('hola', { relleno: 'x'.repeat(9000) }), { ip: ipNueva(), ...NDJSON }), dep), 413);
  });

  it('400 por JSON roto y por esquema', async () => {
    const dep = crearDependencias();
    comprobar(await manejarChat(peticion('{no', { ip: ipNueva(), ...NDJSON }), dep), 400);
    comprobar(await manejarChat(peticion(cuerpoValido('   '), { ip: ipNueva(), ...NDJSON }), dep), 400);
    expect(dep.repo.conversaciones).toHaveLength(0);
  });

  it('429 del ritmo de la conversación, sin guardar', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('uno'), texto('dos')]) });
    const ip = ipNueva();
    await leerTodo(await manejarChat(peticion(cuerpoValido('Hola'), { ip, ...NDJSON }), dep));
    const antes = dep.repo.mensajes.length;
    comprobar(await manejarChat(peticion(cuerpoValido('otra vez'), { ip, ...NDJSON }), dep), 429);
    expect(dep.repo.mensajes).toHaveLength(antes);
  });

  it('409 de otra variante', async () => {
    const dep = crearDependencias();
    const conv = await nuevaConversacion(dep.repo);
    dep.repo.conversaciones.find((c) => c.id === conv.id)!.variante = 'A';
    comprobar(await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep), 409);
  });

  it('500 si algo lanza antes de abrir el flujo', async () => {
    const dep = crearDependencias();
    dep.repo.buscarPorSession = async () => {
      throw new Error('secreto interno');
    };
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
      comprobar(r, 500);
      expect(await r.text()).not.toContain('secreto');
    } finally {
      error.mockRestore();
    }
  });
});

describe('manejador: modo texto con tarjetas de proyecto', () => {
  it('añade al final una línea «titulo: demo» por proyecto; lo guardado es el texto del turno, con las tarjetas aparte', async () => {
    const cliente = crearClienteFalso([herramienta('mostrar_proyectos', { proyecto: 'shopi' }), texto('Mire este trabajo.')]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('Muéstreme algo'), { ip: ipNueva() }), dep);
    const cuerpo = await leerTodo(r);
    const lineas = cuerpo.split('\n');
    expect(lineas[0]).toBe('Mire este trabajo.');
    expect(lineas).toHaveLength(2);
    expect(lineas[1]).toMatch(/^.+: https:\/\/\S+$/);
    const guardada = dep.repo.mensajes[1];
    expect(guardada.content).toBe('Mire este trabajo.');
    expect(guardada.tarjetas).toHaveLength(1);
    const t = guardada.tarjetas![0];
    expect(t.tipo === 'proyecto' && lineas[1]).toBe(t.tipo === 'proyecto' ? `${t.titulo}: ${t.demo}` : '');
  });

  it('sin tarjeta de cotización en modo texto: la cotización no añade líneas ni se guarda como tarjeta', async () => {
    const cliente = crearClienteFalso([herramienta('cotizar', { servicio: 'landing', moneda: 'COP' }), texto('Esa página sale desde su precio de lista.')]);
    const dep = crearDependencias({ cliente });
    const cuerpo = await leerTodo(await manejarChat(peticion(cuerpoValido('¿Cuánto vale una landing?'), { ip: ipNueva() }), dep));
    expect(cuerpo).toBe('Esa página sale desde su precio de lista.');
    expect(dep.repo.mensajes[1].tarjetas ?? []).toEqual([]);
  });
});

describe('manejador: el visitante se va a mitad del turno y no se pierde nada', () => {
  /** Conversación previa con el aviso de autorización ya mostrado, para que `guardar_contacto` guarde. */
  async function conAviso(opciones: Parameters<typeof crearDependencias>[0]) {
    const dep = crearDependencias({ ...opciones, conMantenerVivo: true });
    const conv = await nuevaConversacion(dep.repo, { sessionId: UUID_A });
    await dep.repo.guardarMensaje({
      conversacionId: conv.id,
      role: 'assistant',
      content: `¿A qué nombre y celular le envío la muestra? ${AVISO_AUTORIZACION}`,
    });
    // El freno de 3 s mira el último mensaje del cliente: aquí no hay ninguno.
    return dep;
  }

  const guion = () => [
    {
      bloques: [
        ...herramienta('guardar_contacto', { nombre: 'Ana Pérez', celular: '3001234567' }, 'tu_a').bloques,
        ...herramienta('mostrar_proyectos', { proyecto: 'shopi' }, 'tu_b').bloques,
      ],
    },
    texto('Listo, Ana. Mire este trabajo.'),
  ];

  async function comprobarTodoGuardado(dep: Awaited<ReturnType<typeof conAviso>>) {
    await Promise.all(dep.tareas);
    const roles = dep.repo.mensajes.map((m) => m.role);
    expect(roles).toEqual(['assistant', 'user', 'assistant']);
    const asistente = dep.repo.mensajes[2];
    expect(asistente.content).toBe('Listo, Ana. Mire este trabajo.');
    expect(asistente.tarjetas?.map((t) => t.tipo)).toEqual(['proyecto']);
    expect(dep.repo.conversaciones[0].costUsd).toBeGreaterThan(0);
    expect(dep.repo.leads).toHaveLength(1);
    expect(dep.repo.leads[0]).toMatchObject({ nombre: 'Ana Pérez', telefono: '3001234567' });
    expect(dep.avisos).toContain('contacto_guardado');
  }

  it('(a) el cliente cancela el flujo justo después del primer evento', async () => {
    const dep = await conAviso({ cliente: crearClienteFalso(guion()) });
    const r = await manejarChat(peticion(cuerpoValido('Soy Ana, 3001234567'), { ip: ipNueva(), ...NDJSON }), dep);
    expect(dep.tareas).toHaveLength(1);
    const lector = r.body!.getReader();
    const primero = await lector.read();
    expect(new TextDecoder().decode(primero.value)).toContain('pensando');
    await lector.cancel();
    await comprobarTodoGuardado(dep);
  });

  it('(b) emitir lanza en un evento intermedio: el turno termina y se guarda igual', async () => {
    const dep = await conAviso({ cliente: crearClienteFalso(guion()) });
    const proto = ReadableStreamDefaultController.prototype;
    const original = proto.enqueue;
    let llamadas = 0;
    const espia = jest.spyOn(proto, 'enqueue').mockImplementation(function (this: ReadableStreamDefaultController<unknown>, trozo?: unknown) {
      llamadas++;
      if (llamadas === 2) throw new TypeError('el flujo ya no acepta datos');
      return original.call(this, trozo);
    });
    try {
      const r = await manejarChat(peticion(cuerpoValido('Soy Ana, 3001234567'), { ip: ipNueva(), ...NDJSON }), dep);
      await comprobarTodoGuardado(dep);
      await r.body!.cancel();
      // Tras el fallo no se vuelve a emitir.
      expect(llamadas).toBe(2);
    } finally {
      espia.mockRestore();
    }
  });

  it('la tarea de mantenerVivo no rechaza aunque el cliente se haya ido', async () => {
    const dep = await conAviso({ cliente: crearClienteFalso(guion()) });
    const r = await manejarChat(peticion(cuerpoValido('Soy Ana, 3001234567'), { ip: ipNueva(), ...NDJSON }), dep);
    await r.body!.cancel();
    await expect(Promise.all(dep.tareas)).resolves.toBeDefined();
  });

  it.each([
    ['ya abortada', true],
    ['abortada a mitad', false],
  ])('la señal de la petición (%s) no aborta el turno: termina y guarda', async (_n, yaAbortada) => {
    const control = new AbortController();
    if (yaAbortada) control.abort();
    const cliente = crearClienteFalso([herramienta('mostrar_proyectos', { proyecto: 'shopi' }), texto('Mire este trabajo.')]);
    const dep = crearDependencias({ cliente, conMantenerVivo: true });
    const r = await manejarChat(peticion(cuerpoValido('Muéstreme algo'), { ip: ipNueva(), signal: control.signal, ...NDJSON }), dep);
    if (!yaAbortada) control.abort();
    const es = eventos(await leerTodo(r));
    await Promise.all(dep.tareas);
    expect(es.at(-1)).toEqual({ t: 'fin', estado: 'ok' });
    expect(dep.repo.mensajes[1].content).toBe('Mire este trabajo.');
    expect(dep.repo.mensajes[1].tarjetas).toHaveLength(1);
  });

  it('la señal de la petición tampoco aborta el turno en modo texto', async () => {
    const control = new AbortController();
    control.abort();
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]) });
    const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), signal: control.signal }), dep);
    expect(await leerTodo(r)).toBe('Hola, ¿qué negocio tiene?');
    expect(dep.repo.mensajes.map((m) => m.role)).toEqual(['user', 'assistant']);
  });
});
