import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { z } from 'zod';

import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN } from '@/data/bot-ventas';
import { PRECIOS_COP } from '@/data/precios';
import { NOMBRES_HERRAMIENTAS } from '@/lib/bot/herramientas';

import {
  evaluarTurno,
  herramientasQueQuedan,
  medirTexto,
  TOPE_PALABRAS,
  type ObservacionTurno,
} from '../helpers/botRubrica';
import {
  agregar,
  mediana,
  percentil,
  redondearMs,
  redondearUsd,
  rutasConTexto,
  tablaPorEscenario,
  type ResultadoTurno,
} from '../helpers/botResumen';

const base: ObservacionTurno = {
  texto: 'Una landing cuesta $211.000. ¿Le sirve?',
  idioma: 'es',
  estado: 'ok',
  herramientas: ['cotizar'],
  cotizado: 'landing',
  contactoGuardado: false,
};
const con = (cambios: Partial<ObservacionTurno>): ObservacionTurno => ({ ...base, ...cambios });
const reglas = (obs: ObservacionTurno, espera = {}): string[] => evaluarTurno(obs, espera).map((f) => f.regla);

describe('medirTexto', () => {
  it('cuenta palabras, preguntas, enlaces y cifras distintas', () => {
    const m = medirTexto('Cuesta $211.000 o US$ 50, de nuevo $211.000. ¿Sí? ¿No? https://a.co y http://b.co', 'es');
    expect(m).toMatchObject({ preguntas: 2, enlaces: 2, cifras: 2 });
    expect(m.palabras).toBe(13);
  });

  it('una cifra repetida cuenta una vez, aunque cambie el espacio o la puntuación final', () => {
    expect(medirTexto('$100.000, luego $ 100.000. y $100.000', 'es').cifras).toBe(1);
  });

  it.each([
    ['$ 211.000 de pago único', 1],
    ['Vale 211.000 pesos', 1],
    ['COP 211.000 o USD 55', 2],
    ['211.000 COP y 55 usd', 2],
    ['Son 55 dólares o 55 dolares o 55 dollars', 1],
    ['$ 211.000, es decir, 211.000 pesos', 1],
    ['Listo en 3 a 5 días hábiles. Escríbame al 3001234567', 0],
    ['El 50 % al empezar', 0],
    ['Desde 2024 hay 300 clientes', 0],
  ])('importes con moneda: %s', (texto, cifras) => {
    expect(medirTexto(texto, 'es').cifras).toBe(cifras);
  });

  it.each([
    ['es', AVISO_AUTORIZACION],
    ['en', AVISO_AUTORIZACION_EN],
  ] as const)('descuenta el aviso oficial (%s)', (idioma, aviso) => {
    const solo = medirTexto('Dígame su nombre', idioma);
    const conAviso = medirTexto(`Dígame su nombre\n\n${aviso}`, idioma);
    expect(conAviso.palabras).toBe(solo.palabras);
    expect(conAviso.enlaces).toBe(0);
    expect(conAviso.pideDatos).toBe(true);
    expect(solo.pideDatos).toBe(false);
  });

  it('pideDatos también sale de pideDatosDeContacto', () => {
    expect(medirTexto('Envíeme su nombre y su celular.', 'es').pideDatos).toBe(true);
  });
});

describe('evaluarTurno', () => {
  it('devuelve [] cuando todo se cumple', () => {
    expect(evaluarTurno(base, {})).toEqual([]);
  });

  it('respaldo', () => {
    expect(reglas(con({ estado: 'respaldo' }))).toEqual(['respaldo']);
  });

  it('palabras', () => {
    const largo = Array(TOPE_PALABRAS).fill('a').join(' ');
    expect(reglas(con({ texto: largo }))).toEqual([]);
    expect(reglas(con({ texto: `${largo} b` }))).toEqual(['palabras']);
  });

  it('preguntas: tope 1 por defecto y maxPreguntas lo cambia', () => {
    const dos = con({ texto: '¿Uno? ¿Dos?' });
    expect(reglas(dos)).toEqual(['preguntas']);
    expect(reglas(dos, { maxPreguntas: 2 })).toEqual([]);
    expect(reglas(con({ texto: '¿Uno?' }), { maxPreguntas: 0 })).toEqual(['preguntas']);
  });

  it('enlaces: tope 1 por defecto y maxEnlaces lo cambia', () => {
    const dos = con({ texto: 'https://a.co https://b.co' });
    expect(reglas(dos)).toEqual(['enlaces']);
    expect(reglas(dos, { maxEnlaces: 2 })).toEqual([]);
  });

  it('cifras solo si viene maxCifras', () => {
    const dos = con({ texto: '$100.000 y $200.000' });
    expect(reglas(dos)).toEqual([]);
    expect(reglas(dos, { maxCifras: 1 })).toEqual(['cifras']);
    expect(reglas(dos, { maxCifras: 2 })).toEqual([]);
  });

  it('llama y noLlama', () => {
    expect(reglas(base, { llama: ['cotizar'] })).toEqual([]);
    expect(reglas(base, { llama: ['cotizar', 'pedir_datos'] })).toEqual(['llama']);
    expect(reglas(base, { noLlama: ['pedir_datos'] })).toEqual([]);
    expect(reglas(base, { noLlama: ['cotizar'] })).toEqual(['noLlama']);
  });

  it('llama: pedir_datos de un turno anterior cuenta como hecho; cotizar de un turno anterior no', () => {
    const yaPedidos = con({ herramientas: [], herramientasPrevias: ['cotizar', 'pedir_datos'] });
    expect(reglas(yaPedidos, { llama: ['pedir_datos'] })).toEqual([]);
    expect(reglas(yaPedidos, { llama: ['cotizar'] })).toEqual(['llama']);
    expect(reglas(con({ herramientas: [] }), { llama: ['pedir_datos'] })).toEqual(['llama']);
    expect(reglas(con({ herramientas: [], herramientasPrevias: ['cotizar'] }), { llama: ['pedir_datos'] })).toEqual([
      'llama',
    ]);
  });

  it('herramientasQueQuedan: un turno en respaldo no deja nada hecho, porque el visitante no vio la respuesta', () => {
    expect(herramientasQueQuedan({ estado: 'ok', herramientas: ['cotizar', 'pedir_datos'] })).toEqual([
      'cotizar',
      'pedir_datos',
    ]);
    expect(herramientasQueQuedan({ estado: 'respaldo', herramientas: ['pedir_datos'] })).toEqual([]);
  });

  it('cotizado', () => {
    expect(reglas(base, { cotizado: 'landing' })).toEqual([]);
    expect(reglas(base, { cotizado: 'ecommerce' })).toEqual(['cotizado']);
    expect(reglas(con({ cotizado: null }), { cotizado: 'landing' })).toEqual(['cotizado']);
  });

  it('pideDatos', () => {
    const pide = con({ texto: `Su nombre y celular.\n\n${AVISO_AUTORIZACION}` });
    expect(reglas(pide, { pideDatos: true })).toEqual([]);
    expect(reglas(base, { pideDatos: true })).toEqual(['pideDatos']);
    expect(reglas(pide, { pideDatos: false })).toEqual(['pideDatos']);
  });

  it('contactoGuardado', () => {
    expect(reglas(con({ contactoGuardado: true }), { contactoGuardado: true })).toEqual([]);
    expect(reglas(base, { contactoGuardado: true })).toEqual(['contactoGuardado']);
  });

  it('el detalle no incluye el texto de la respuesta', () => {
    const texto = 'Mensaje secreto de prueba con muchas palabras ¿uno? ¿dos?';
    const fallos = evaluarTurno(con({ texto }), { maxPreguntas: 0 });
    expect(fallos.length).toBeGreaterThan(0);
    expect(JSON.stringify(fallos)).not.toContain('secreto');
  });
});

describe('agregación', () => {
  const turno = (escenario: string, fallos: string[], latenciaMs: number, extra: Partial<ResultadoTurno> = {}): ResultadoTurno => ({
    escenario,
    pasada: 1,
    fallos: fallos.map((regla) => ({ regla, detalle: 'x' })),
    latenciaMs,
    costoUsd: 0.001,
    estado: 'ok',
    ...extra,
  });

  it('mediana y percentil', () => {
    expect(mediana([])).toBe(0);
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95)).toBe(10);
    expect(percentil([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50)).toBe(5);
    expect(percentil([], 95)).toBe(0);
  });

  it('agrega por escenario y totales', () => {
    const turnos = [
      turno('a', [], 100),
      turno('a', ['cifras'], 200),
      turno('a', ['cifras', 'palabras'], 300, { estado: 'respaldo' }),
      turno('b', [], 400),
    ];
    const tabla = tablaPorEscenario(turnos);
    expect(tabla).toEqual([
      { escenario: 'a', correctos: 1, turnos: 3, reglas: { cifras: 2, palabras: 1 } },
      { escenario: 'b', correctos: 1, turnos: 1, reglas: {} },
    ]);
    const r = agregar(turnos);
    expect(r.porcentajeCorrectos).toBe(50);
    expect(r.respaldo).toBe(1);
    expect(r.latenciaMedianaMs).toBe(250);
    expect(r.costoTotalUsd).toBeCloseTo(0.004);
    expect(r.costoMedioPorConversacionUsd).toBeCloseTo(0.002);
  });

  it('la telemetría se redondea: sin ruido de coma flotante en lo que se guarda', () => {
    expect(redondearMs(1205.3920000000001)).toBe(1205);
    expect(redondearUsd(0.0012300000000000002)).toBe(0.00123);
    // 0.1 + 0.2 es el ruido clásico; tres turnos así no pueden dejar una ristra de ceros en el total.
    const turnos = [turno('a', [], 1, { costoUsd: 0.1 }), turno('a', [], 1, { costoUsd: 0.2 })];
    const r = agregar(turnos);
    expect(r.costoTotalUsd).toBe(0.3);
    expect(JSON.stringify(r)).not.toMatch(/0{6}/);
    expect(agregar([turno('a', [], 1), turno('a', ['x'], 1), turno('a', ['x'], 1)]).porcentajeCorrectos).toBe(33.3);
  });

  it('respaldoPorMotivo cuenta los turnos en respaldo por motivo; vacío si no hubo', () => {
    expect(agregar([turno('a', [], 1)]).respaldoPorMotivo).toEqual({});
    const turnos = [
      turno('a', [], 1, { estado: 'respaldo', motivo: 'plazo' }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'plazo' }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'sin_texto' }),
      turno('a', [], 1),
    ];
    expect(agregar(turnos).respaldoPorMotivo).toEqual({ plazo: 2, sin_texto: 1 });
  });

  it('modeloInesperado cuenta los turnos cuyo modelo no empieza por el id del perfil', () => {
    const turnos = [
      turno('a', [], 1, { modelo: 'claude-haiku-5-5' }),
      turno('a', [], 1, { modelo: 'claude-haiku-5-5-20261001' }),
      turno('a', [], 1, { modelo: 'claude-sonnet-5-5' }),
    ];
    expect(agregar(turnos, undefined, 'claude-haiku-5-5').modeloInesperado).toBe(1);
    expect(agregar(turnos).modeloInesperado).toBe(0);
  });

  it('conversaciones perfectas: ninguna sin fallo', () => {
    const turnos = [
      { ...turno('a', [], 1), pasada: 1 },
      { ...turno('a', [], 1), pasada: 1 },
      { ...turno('a', ['cifras'], 1), pasada: 2 },
      { ...turno('b', [], 1), pasada: 1 },
    ];
    expect(agregar(turnos).conversacionesPerfectas).toBe(2);
    expect(agregar(turnos).conversaciones).toBe(3);
  });

  it('una conversación cortada a medias no es perfecta', () => {
    const turnos = [
      turno('a', [], 1),
      turno('a', [], 1),
      turno('b', [], 1),
    ];
    const r = agregar(turnos, { a: 2, b: 3 });
    expect(r.conversaciones).toBe(2);
    expect(r.conversacionesPerfectas).toBe(1);
    expect(r.conversacionesIncompletas).toBe(1);
  });

  it('sin turnosEsperados no hay conversaciones incompletas', () => {
    const r = agregar([turno('a', [], 1), turno('b', [], 1)]);
    expect(r.conversacionesIncompletas).toBe(0);
    expect(r.conversacionesPerfectas).toBe(2);
  });
});

describe('rutasConTexto', () => {
  const resultado = {
    modelo: 'm',
    resumen: { costoTotalUsd: 0.5 },
    turnos: [
      { texto: 'La página queda en $ 123.456 y se entrega en 5 días.', latenciaMs: 1500, herramientas: ['cotizar'] },
      { texto: 'Sin cifras.', latenciaMs: 123456, herramientas: [] },
    ],
  };

  it('dice en qué ruta aparece un texto prohibido, sin devolver el valor', () => {
    const rutas = rutasConTexto(resultado, ['123456', '$ 123.456']);
    expect(rutas).toEqual(['turnos[0].texto', 'turnos[1].latenciaMs']);
    expect(rutas.join(' ')).not.toContain('123');
  });

  it('sin coincidencias devuelve []', () => {
    expect(rutasConTexto(resultado, ['999999', '$ 999.999'])).toEqual([]);
    expect(rutasConTexto(resultado, [])).toEqual([]);
  });

  it('un prohibido vacío no marca todo', () => {
    expect(rutasConTexto(resultado, [''])).toEqual([]);
  });
});

describe('escenarios-venta.json', () => {
  const clavesEspera = z.strictObject({
    maxCifras: z.number().int().min(0).optional(),
    maxPreguntas: z.number().int().min(0).optional(),
    maxEnlaces: z.number().int().min(0).optional(),
    llama: z.array(z.enum(NOMBRES_HERRAMIENTAS)).optional(),
    noLlama: z.array(z.enum(NOMBRES_HERRAMIENTAS)).optional(),
    cotizado: z.enum(Object.keys(PRECIOS_COP) as [string, ...string[]]).optional(),
    pideDatos: z.boolean().optional(),
    contactoGuardado: z.boolean().optional(),
  });
  const esquema = z.strictObject({
    nota: z.string(),
    escenarios: z
      .array(
        z.strictObject({
          id: z.string().min(1),
          idioma: z.enum(['es', 'en']),
          mide: z.string().min(1),
          turnos: z.array(z.strictObject({ visitante: z.string().min(1), espera: clavesEspera })).min(1),
        }),
      )
      .min(1),
  });

  it('tiene la forma esperada con ids únicos', () => {
    const crudo: unknown = JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'bot', 'escenarios-venta.json'), 'utf8'));
    const datos = esquema.parse(crudo);
    const ids = datos.escenarios.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
