/**
 * Latencia del turno (falla 1): cronómetro por fase, lecturas a la base en paralelo, texto antes de guardar y
 * `fin` sin esperar la contabilidad. Repositorio en memoria, sin red.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { manejarChat } from '@/lib/bot/manejador';
import { leerLineaNdjson, TIPO_NDJSON, type EventoBot } from '@/lib/bot/tarjetas';
import { crearCronometro, type TiemposTurno } from '@/lib/bot/tiempos';

import {
  crearClienteFalso,
  crearDependencias,
  cuerpoValido,
  herramienta,
  nuevaConversacion,
  peticion,
  texto,
} from '../helpers/bot';

let n = 0;
const ipNueva = () => `198.51.102.${++n}`;
const NDJSON = { accept: `${TIPO_NDJSON}, text/plain;q=0.5` };

/** Compuerta: una promesa que la prueba abre cuando quiere. */
function compuerta(): { abierta: Promise<void>; abrir: () => void } {
  let abrir = () => undefined as void;
  const abierta = new Promise<void>((r) => {
    abrir = r;
  });
  return { abierta, abrir };
}

/** Lee el flujo NDJSON poco a poco: `hasta` devuelve en cuanto se cumple la condición sobre lo leído. */
function lectorDeEventos(r: Response) {
  if (!r.body) throw new Error('sin cuerpo');
  const lector = r.body.getReader();
  const decodificador = new TextDecoder();
  const leidos: EventoBot[] = [];
  let bufer = '';
  let terminado = false;
  async function uno(): Promise<void> {
    const { done, value } = await lector.read();
    if (done) {
      terminado = true;
      return;
    }
    bufer += decodificador.decode(value, { stream: true });
    let corte = bufer.indexOf('\n');
    while (corte !== -1) {
      const e = leerLineaNdjson(bufer.slice(0, corte));
      if (e) leidos.push(e);
      bufer = bufer.slice(corte + 1);
      corte = bufer.indexOf('\n');
    }
  }
  return {
    leidos,
    async hasta(condicion: (es: EventoBot[]) => boolean): Promise<void> {
      while (!condicion(leidos)) {
        if (terminado) throw new Error(`el flujo terminó sin cumplir la condición: ${JSON.stringify(leidos)}`);
        await uno();
      }
    },
  };
}

const hayFin = (es: EventoBot[]) => es.some((e) => e.t === 'fin');
const textoDe = (es: EventoBot[]) => es.flatMap((e) => (e.t === 'texto' ? [e.v] : [])).join('');

/** Último registro `[bot] tiempos`, ya interpretado. */
function tiemposRegistrados(espia: jest.SpyInstance): TiemposTurno & { estado: string } {
  const lineas = espia.mock.calls.map((c) => String(c[0])).filter((l) => l.startsWith('[bot] tiempos '));
  const ultima = lineas.at(-1);
  if (!ultima) throw new Error('no hubo registro de tiempos');
  return JSON.parse(ultima.slice('[bot] tiempos '.length)) as TiemposTurno & { estado: string };
}

describe('cronómetro del turno', () => {
  it('suma el tiempo de pared por fase, marca primer texto y fin una sola vez y redondea a ms', async () => {
    let t = 1000;
    const c = crearCronometro(() => t);
    await c.medir('base', async () => {
      t += 30.4;
    });
    await c.medir('modelo', async () => {
      t += 200;
    });
    c.llamada({ ms: 200.2, primerTextoMs: null, cacheLeida: 15000, cacheEscrita: 0 });
    c.marcar('primerTexto');
    t += 1;
    c.marcar('primerTexto');
    await c.medir('herramientas', async () => {
      t += 10;
    });
    await c.medir('base', async () => {
      t += 20;
    });
    c.marcar('fin');
    await c.medir('guardado', async () => {
      t += 7;
    });
    t += 2;
    expect(c.resumen()).toEqual({
      base: 50,
      modelo: 200,
      herramientas: 10,
      guardado: 7,
      total: 270,
      primerTexto: 230,
      fin: 261,
      llamadas: [{ ms: 200, primerTextoMs: null, cacheLeida: 15000, cacheEscrita: 0 }],
    });
  });

  it('una tarea que lanza también cuenta su tiempo y el error sigue su camino', async () => {
    let t = 0;
    const c = crearCronometro(() => t);
    await expect(
      c.medir('base', async () => {
        t += 40;
        throw new Error('caída');
      }),
    ).rejects.toThrow('caída');
    expect(c.resumen().base).toBe(40);
  });
});

describe('manejador: tiempos por fase en el registro', () => {
  it('cada turno deja una línea `[bot] tiempos` con base, modelo, herramientas, guardado y una entrada por llamada', async () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const dep = crearDependencias({
        cliente: crearClienteFalso([
          herramienta('mostrar_proyectos', { proyecto: 'shopi' }),
          texto('Mire este trabajo de Omar.'),
        ]),
        conMantenerVivo: true,
      });
      const r = await manejarChat(peticion(cuerpoValido('Quiero ver trabajos'), { ip: ipNueva(), ...NDJSON }), dep);
      await r.text();
      await Promise.all(dep.tareas);
      const t = tiemposRegistrados(info);
      expect(t.estado).toBe('ok');
      for (const fase of ['base', 'modelo', 'herramientas', 'guardado', 'total'] as const) {
        expect(typeof t[fase]).toBe('number');
        expect(t[fase]).toBeGreaterThanOrEqual(0);
      }
      expect(t.llamadas).toHaveLength(2);
      expect(typeof t.fin).toBe('number');
      // Solo números y el estado: ningún texto del visitante ni del bot.
      const linea = info.mock.calls.map((c) => String(c[0])).find((l) => l.startsWith('[bot] tiempos ')) ?? '';
      expect(linea).not.toContain('Omar');
      expect(linea).not.toContain('trabajos');
    } finally {
      info.mockRestore();
    }
  });

  it('el modo texto también registra los tiempos', async () => {
    const info = jest.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]) });
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
      await r.text();
      expect(tiemposRegistrados(info).llamadas).toHaveLength(1);
    } finally {
      info.mockRestore();
    }
  });
});

describe('manejador: menos esperas en serie', () => {
  it('interruptor, gasto y aviso mostrado se leen mientras se guarda el mensaje del visitante', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]) });
    await nuevaConversacion(dep.repo);
    const orden: string[] = [];
    const g = compuerta();
    const guardar = dep.repo.guardarMensaje.bind(dep.repo);
    dep.repo.guardarMensaje = async (m) => {
      if (m.role === 'user') {
        orden.push('guardar:inicio');
        await g.abierta;
        orden.push('guardar:fin');
      }
      return guardar(m);
    };
    const aviso = dep.repo.avisoAutorizacionMostrado.bind(dep.repo);
    dep.repo.avisoAutorizacionMostrado = async (id) => {
      orden.push('aviso');
      return aviso(id);
    };
    const gasto = dep.repo.gastoUsdDesde.bind(dep.repo);
    dep.repo.gastoUsdDesde = async (d) => {
      orden.push('gasto');
      return gasto(d);
    };
    const interruptor = dep.interruptorAdmin;
    dep.interruptorAdmin = async () => {
      orden.push('interruptor');
      return interruptor();
    };

    const respuesta = manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva() }), dep);
    // Deja correr las lecturas mientras el guardado sigue cerrado.
    for (let i = 0; i < 20 && orden.length < 4; i++) await new Promise((r) => setImmediate(r));
    g.abrir();
    await (await respuesta).text();

    const fin = orden.indexOf('guardar:fin');
    expect(orden.indexOf('guardar:inicio')).toBeGreaterThanOrEqual(0);
    for (const lectura of ['aviso', 'gasto', 'interruptor']) {
      expect(orden.indexOf(lectura)).toBeGreaterThanOrEqual(0);
      expect(orden.indexOf(lectura)).toBeLessThan(fin);
    }
  });

  it('el historial que recibe el modelo sigue incluyendo el mensaje recién guardado', async () => {
    const cliente = crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]);
    const dep = crearDependencias({ cliente });
    const r = await manejarChat(peticion(cuerpoValido('Tengo una panadería'), { ip: ipNueva() }), dep);
    await r.text();
    const mensajes = cliente.llamadas[0]?.messages ?? [];
    const delUsuario = mensajes.filter((m) => m.role === 'user');
    expect(delUsuario.at(-1)?.content).toBe('Tengo una panadería');
  });
});

describe('manejador NDJSON: el visitante no espera la contabilidad', () => {
  it('el texto sale antes de guardar el mensaje del asistente; `fin` sale después de guardarlo y sin esperar sumarUso', async () => {
    const dep = crearDependencias({
      cliente: crearClienteFalso([texto('Con gusto le ayudo con su página.')]),
      conMantenerVivo: true,
    });
    const guardado = compuerta();
    const uso = compuerta();
    let asistenteGuardado = false;
    const guardar = dep.repo.guardarMensaje.bind(dep.repo);
    dep.repo.guardarMensaje = async (m) => {
      if (m.role === 'assistant') {
        await guardado.abierta;
        await guardar(m);
        asistenteGuardado = true;
        return;
      }
      return guardar(m);
    };
    const sumar = dep.repo.sumarUso.bind(dep.repo);
    let usoSumado = false;
    dep.repo.sumarUso = async (id, u) => {
      await uso.abierta;
      await sumar(id, u);
      usoSumado = true;
    };

    const r = await manejarChat(peticion(cuerpoValido('Quiero una página'), { ip: ipNueva(), ...NDJSON }), dep);
    const lector = lectorDeEventos(r);

    await lector.hasta((es) => textoDe(es) === 'Con gusto le ayudo con su página.');
    expect(asistenteGuardado).toBe(false);
    expect(hayFin(lector.leidos)).toBe(false);

    guardado.abrir();
    await lector.hasta(hayFin);
    expect(asistenteGuardado).toBe(true);
    expect(usoSumado).toBe(false);

    uso.abrir();
    await Promise.all(dep.tareas);
    expect(usoSumado).toBe(true);
    const conv = dep.repo.conversaciones[0];
    expect(conv?.costUsd ?? 0).toBeGreaterThan(0);
  });

  it('si sumarUso falla después de `fin`, el visitante ya tiene su respuesta y solo se registra el nombre del error', async () => {
    const dep = crearDependencias({ cliente: crearClienteFalso([texto('Hola, ¿qué negocio tiene?')]), conMantenerVivo: true });
    dep.repo.sumarUso = async () => {
      throw new TypeError('detalle interno');
    };
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await manejarChat(peticion(cuerpoValido('Hola'), { ip: ipNueva(), ...NDJSON }), dep);
      const lineas = (await r.text()).split('\n').filter(Boolean);
      expect(JSON.parse(lineas.at(-1) ?? '{}')).toEqual({ t: 'fin', estado: 'ok' });
      await Promise.all(dep.tareas);
      const mensajes = error.mock.calls.map((c) => String(c[0])).join('\n');
      expect(mensajes).toContain('TypeError');
      expect(mensajes).not.toContain('detalle interno');
    } finally {
      error.mockRestore();
    }
  });
});

describe('región de las funciones', () => {
  it('las funciones corren junto a la base (Supabase en sa-east-1 → gru1, São Paulo)', () => {
    const config = JSON.parse(readFileSync(join(__dirname, '..', '..', 'vercel.json'), 'utf8')) as { regions?: string[] };
    expect(config.regions).toEqual(['gru1']);
  });
});
