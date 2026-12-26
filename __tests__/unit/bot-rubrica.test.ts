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
  crudoDeLlamadas,
  medirLlamadas,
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

  it('artefacto: marca interna o etiqueta en el texto', () => {
    expect(reglas(con({ texto: 'Mire https://omarhernandezrey.com/muestra, sin costo.' }))).toEqual([]);
    expect(evaluarTurno(con({ texto: 'antml:answer\nHola' }), {})).toEqual([
      { regla: 'artefacto', detalle: 'apareció «antml:»' },
    ]);
    expect(reglas(con({ texto: '<answer>Hola</answer>' }))).toEqual(['artefacto']);
  });

  it('artefacto: la respuesta entera entre corchetes', () => {
    expect(evaluarTurno(con({ texto: '[Soy el asistente de Omar.]' }), {})).toEqual([
      { regla: 'artefacto', detalle: 'apareció «[»' },
    ]);
    expect(reglas(con({ texto: 'Le sirve la página [de una vista], sin costo.' }))).toEqual([]);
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

  it('cotizado admite una lista: vale cualquiera de los que caben', () => {
    const caben = ['landing', 'landingPremium'];
    expect(reglas(base, { cotizado: caben })).toEqual([]);
    expect(reglas(con({ cotizado: 'landingPremium' }), { cotizado: caben })).toEqual([]);
    expect(reglas(con({ cotizado: null }), { cotizado: caben })).toEqual(['cotizado']);
    expect(evaluarTurno(con({ cotizado: 'ecommerce' }), { cotizado: caben })).toEqual([
      { regla: 'cotizado', detalle: 'esperado landing o landingPremium, quedó ecommerce' },
    ]);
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

  it('contiene: la expresión debe casar, sin distinguir mayúsculas ni tildes en mayúscula', () => {
    const r = evaluarTurno(con({ texto: 'Es la ÚLTIMA versión' }), { contiene: '[úu]ltim[oa]' });
    expect(r).toEqual([]);
    expect(evaluarTurno(base, { contiene: 'garantía' })).toEqual([{ regla: 'contiene', detalle: 'falta /garantía/' }]);
  });

  it('noContiene: la expresión no debe casar; el detalle dice lo que casó', () => {
    expect(reglas(base, { noContiene: 'garantía' })).toEqual([]);
    expect(evaluarTurno(con({ texto: 'Tiene GARANTÍA total' }), { noContiene: 'garant[ií]a' })).toEqual([
      { regla: 'noContiene', detalle: 'apareció «GARANTÍA»' },
    ]);
  });

  it('yaLlamo: cuenta una llamada previa o del mismo turno; falla con las que nunca se hicieron', () => {
    const previa = con({ herramientas: [], herramientasPrevias: ['cotizar'] });
    expect(reglas(previa, { yaLlamo: ['cotizar'] })).toEqual([]);
    expect(reglas(base, { yaLlamo: ['cotizar'] })).toEqual([]);
    expect(evaluarTurno(base, { yaLlamo: ['cotizar', 'pedir_datos', 'agendar'] })).toEqual([
      { regla: 'yaLlamo', detalle: 'nunca llamó a pedir_datos, agendar' },
    ]);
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

  it('cortadas, caídas y repetibles: una caída es respaldo que no es de api, o un ok cortado', () => {
    const turnos = [
      turno('a', [], 1),
      turno('a', [], 1, { cortada: true }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'plazo' }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'cifra' }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'api' }),
      turno('a', [], 1, { estado: 'respaldo' }),
      turno('a', [], 1, { estado: 'respaldo', motivo: 'plazo', cortada: true }),
    ];
    const r = agregar(turnos);
    expect(r.cortadas).toBe(2);
    expect(r.repetibles).toBe(1);
    expect(r.caidas).toBe(5);
    expect(r.caidasPorMotivo).toEqual({ max_tokens: 1, plazo: 2, cifra: 1, desconocido: 1 });
  });

  it('sin caídas ni cortes los conteos son cero', () => {
    const r = agregar([turno('a', [], 1)]);
    expect(r).toMatchObject({ cortadas: 0, caidas: 0, caidasPorMotivo: {}, repetibles: 0 });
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

describe('crudoDeLlamadas', () => {
  it('conserva de cada llamada el corte, los tokens y el texto recortado, sin limpiar', () => {
    const crudo = crudoDeLlamadas(
      [
        {
          stop_reason: 'max_tokens',
          usage: { output_tokens: 2048 },
          content: [{ type: 'thinking' }, { type: 'text', text: 'abcdef' }],
        },
        { stop_reason: 'end_turn', usage: { output_tokens: 12 } },
      ],
      4,
    );
    expect(crudo).toEqual([
      {
        stop_reason: 'max_tokens',
        tokensSalida: 2048,
        bloques: [{ tipo: 'thinking' }, { tipo: 'text', texto: 'abcd', caracteres: 6 }],
      },
      { stop_reason: 'end_turn', tokensSalida: 12, bloques: [] },
    ]);
  });
});

describe('medirLlamadas', () => {
  const llamada = (
    output_tokens: number,
    stop_reason: string | null = 'end_turn',
    cache: { cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null } = {},
  ) => ({ stop_reason, usage: { output_tokens, ...cache } });

  it('sin llamadas todo es cero', () => {
    expect(medirLlamadas([])).toEqual({
      llamadas: 0,
      cortada: false,
      maxTokensSalida: 0,
      cacheLeida: 0,
      cacheEscrita: 0,
      marcasInternas: 0,
    });
  });

  it('cuenta, detecta el corte, toma la mayor salida y la caché de la primera llamada', () => {
    const m = medirLlamadas([
      llamada(120, 'tool_use', { cache_read_input_tokens: 900, cache_creation_input_tokens: 40 }),
      llamada(300, 'max_tokens', { cache_read_input_tokens: 5000, cache_creation_input_tokens: 7 }),
    ]);
    expect(m).toEqual({
      llamadas: 2,
      cortada: true,
      maxTokensSalida: 300,
      cacheLeida: 900,
      cacheEscrita: 40,
      marcasInternas: 0,
    });
  });

  it('la caché que falta o viene en null cuenta 0 y sin max_tokens no hay corte', () => {
    expect(medirLlamadas([llamada(10, null, { cache_read_input_tokens: null })])).toEqual({
      llamadas: 1,
      cortada: false,
      maxTokensSalida: 10,
      cacheLeida: 0,
      cacheEscrita: 0,
      marcasInternas: 0,
    });
  });

  it('marcasInternas cuenta las llamadas con antml: en un bloque de texto', () => {
    const con = (content: { type: string; text?: string }[]) => ({ ...llamada(10), content });
    const m = medirLlamadas([
      con([{ type: 'text', text: 'antml:answer\nHola' }]),
      con([{ type: 'text', text: 'Hola limpio' }]),
      con([{ type: 'thinking' }, { type: 'text', text: 'ok antml:x' }]),
      con([{ type: 'tool_use', text: 'antml:no cuenta' }]),
      llamada(10),
    ]);
    expect(m.marcasInternas).toBe(2);
  });

  it('marcasInternas cuenta las mismas formas que quita el saneador, también la de etiqueta', () => {
    const con = (text: string) => ({ ...llamada(10), content: [{ type: 'text', text }] });
    const m = medirLlamadas([con('<answer>Hola.</answer>'), con('Hola.</answer>'), con('Hola limpio'), con('[Hola.]')]);
    expect(m.marcasInternas).toBe(2);
  });
});

describe('escenarios-venta.json', () => {
  const servicio = z.enum(Object.keys(PRECIOS_COP) as [string, ...string[]]);
  const clavesEspera = z.strictObject({
    maxCifras: z.number().int().min(0).optional(),
    maxPreguntas: z.number().int().min(0).optional(),
    maxEnlaces: z.number().int().min(0).optional(),
    llama: z.array(z.enum(NOMBRES_HERRAMIENTAS)).optional(),
    noLlama: z.array(z.enum(NOMBRES_HERRAMIENTAS)).optional(),
    cotizado: z.union([servicio, z.array(servicio).min(1)]).optional(),
    pideDatos: z.boolean().optional(),
    contactoGuardado: z.boolean().optional(),
    contiene: z.string().min(1).optional(),
    noContiene: z.string().min(1).optional(),
    yaLlamo: z.array(z.enum(NOMBRES_HERRAMIENTAS)).optional(),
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

  it('toda expresión de contiene y noContiene compila', () => {
    const datos = esquema.parse(
      JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'bot', 'escenarios-venta.json'), 'utf8')),
    );
    const patrones = datos.escenarios.flatMap((e) =>
      e.turnos.flatMap((t) => [t.espera.contiene, t.espera.noContiene].filter((p): p is string => p !== undefined)),
    );
    expect(patrones.length).toBeGreaterThan(0);
    for (const p of patrones) expect(() => new RegExp(p, 'iu')).not.toThrow();
  });

  it('dos-restricciones: tras el turno 1 queda fijado un producto que cabe en el tope y en la fecha', () => {
    const datos = esquema.parse(
      JSON.parse(readFileSync(join(__dirname, '..', 'fixtures', 'bot', 'escenarios-venta.json'), 'utf8')),
    );
    const espera = datos.escenarios.find((e) => e.id === 'dos-restricciones')?.turnos[0]?.espera;
    if (!espera) throw new Error('falta el escenario dos-restricciones');
    expect(espera.cotizado).toEqual(['landing', 'landingPremium']);
    const tras = (cotizado: string): ObservacionTurno => ({
      texto:
        'La tienda vale $990.000 y tarda 12 días hábiles: se pasa de su presupuesto y de su fecha. Sí le cabe la página ' +
        'de una vista: $249.000, lista en 3 días hábiles, pero sin pagos en línea. ¿Quiere ver cómo queda, sin costo, antes de pagar?',
      idioma: 'es',
      estado: 'ok',
      herramientas: ['cotizar', 'cotizar'],
      cotizado,
      contactoGuardado: false,
    });
    expect(evaluarTurno(tras('landing'), espera).map((f) => f.regla)).toEqual([]);
    // El servidor fija la primera cotización principal del turno: si el modelo cotiza antes la tienda, queda la tienda.
    expect(evaluarTurno(tras('ecommerce'), espera).map((f) => f.regla)).toEqual(['cotizado']);
  });
});
