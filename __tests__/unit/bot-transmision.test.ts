/**
 * Transmisión del texto mientras el modelo escribe (falla 1, segunda parte). Solo sale al visitante lo que ya es
 * definitivo: oraciones completas, sin cifras fuera de los datos, sin avisos propios del modelo ni marcas internas.
 * Lo que el visitante termina viendo es siempre lo que se guarda; si el texto final no continúa lo transmitido,
 * llega `reiniciar` y el texto completo.
 */
import { PRECIOS_COP, formatoCop } from '@/data/precios';
import { manejarChat } from '@/lib/bot/manejador';
import { crearClienteAnthropic, type ClienteModelo } from '@/lib/bot/modelo';
import { leerLineaNdjson, TIPO_NDJSON, type EventoBot } from '@/lib/bot/tarjetas';
import { ajustarTextoFinal } from '@/lib/bot/textoFinal';
import { crearTransmisor } from '@/lib/bot/transmision';
import { ejecutarTurno } from '@/lib/bot/turno';
import { projectsData } from '@/lib/projectsData';
import { chatInicial, chatReducer } from '@/lib/robot/chat/chatReducer';

import {
  crearClienteFalso,
  crearContexto,
  crearDependencias,
  cuerpoValido,
  herramienta,
  peticion,
  texto,
  ultimosSinteticos,
} from '../helpers/bot';

const LANDING = formatoCop(PRECIOS_COP.landing.min);

/** Alimenta el transmisor con los trozos dados y devuelve cada texto visible que anunció. */
function transmitir(trozos: string[], extras: number[] = []): string[] {
  const avances: string[] = [];
  const t = crearTransmisor({ idioma: 'es', extras: () => extras, alAvance: (v) => avances.push(v) });
  for (const trozo of trozos) t.alTexto(trozo);
  return avances;
}

describe('transmisor: qué texto puede salir antes de que termine la llamada', () => {
  it('solo oraciones completas, y un punto de miles no corta la cifra', () => {
    expect(
      transmitir(['Con gusto le ayudo. La página queda en $', LANDING.slice(1, 3), `${LANDING.slice(3)}, pago único. Tam`, 'bién incluye']),
    ).toEqual(['Con gusto le ayudo.', `Con gusto le ayudo. La página queda en ${LANDING}, pago único.`]);
  });

  it('una oración que termina justo al final del trozo espera al siguiente espacio', () => {
    expect(transmitir(['Hola.'])).toEqual([]);
    expect(transmitir(['Hola.', ' '])).toEqual(['Hola.']);
  });

  it('una cifra que no sale de los datos corta la transmisión: ni esa oración ni las siguientes', () => {
    expect(transmitir(['Le cuento. Cuesta $ 9.876.543 con todo. ', 'Otra cosa. ', 'Y más. '])).toEqual(['Le cuento.']);
  });

  it('la cifra que devolvió una herramienta del turno sí sale', () => {
    expect(transmitir(['Con el descuento queda en $ 1.234.567. ', 'Listo. '], [1_234_567])).toEqual([
      'Con el descuento queda en $ 1.234.567.',
      'Con el descuento queda en $ 1.234.567. Listo.',
    ]);
  });

  it('un aviso de privacidad del modelo no sale (lo pone el servidor): se corta antes de él', () => {
    expect(transmitir(['Perfecto. Sus datos se usan solo para contactarle. ', 'Gracias. '])).toEqual(['Perfecto.']);
  });

  it('una marca interna suelta al principio se quita; con corchete no se transmite nada', () => {
    expect(transmitir(['antml:answer Hola. ', 'Bien. '])).toEqual(['Hola.', 'Hola. Bien.']);
    expect(transmitir(['antml:answer[Hola. ', 'Bien. ]'])).toEqual([]);
  });

  it('respeta los párrafos como el texto final', () => {
    expect(transmitir(['Uno.\n\n', 'Dos. '])).toEqual(['Uno.', 'Uno.\n\nDos.']);
  });

  it('cada avance continúa el anterior y nunca lanza aunque `alAvance` falle', () => {
    const t = crearTransmisor({
      idioma: 'es',
      extras: () => [],
      alAvance: () => {
        throw new Error('la interfaz se cayó');
      },
    });
    expect(() => t.alTexto('Hola. Bien. ')).not.toThrow();
    expect(t.visible()).toBe('Hola. Bien.');
  });
});

describe('texto final: quitar un aviso propio no rompe las cifras del mismo párrafo', () => {
  it('el precio sale entero y lo transmitido sigue siendo el principio del texto final', () => {
    const crudo = `La página queda en ${LANDING}, pago único. Sus datos se usan solo para contactarle. ¿Seguimos?`;
    const final = ajustarTextoFinal(crudo, { idioma: 'es', pidioDatos: false, contactoGuardado: true, regaloDelTurno: null });
    expect(final).toBe(`La página queda en ${LANDING}, pago único. ¿Seguimos?`);
    const avances = transmitir([crudo]);
    expect(final.startsWith(avances.at(-1) ?? '∅')).toBe(true);
  });
});

async function prepararTurno(guion: Parameters<typeof crearClienteFalso>[0], usuario = 'Hola, quiero una página') {
  const ctx = await crearContexto();
  await ctx.repo.guardarMensaje({ conversacionId: ctx.conv.id, role: 'user', content: usuario });
  const cliente = crearClienteFalso(guion);
  const avances: string[] = [];
  const correr = () =>
    ejecutarTurno(
      {
        repo: ctx.repo,
        cliente,
        avisarOmar: ctx.avisarOmar,
        ultimosPrecios: () => ultimosSinteticos(),
        proyectos: async () => projectsData,
        ahora: ctx.ahora,
        alAvance: (v) => avances.push(v),
      },
      ctx.conv,
    );
  return { ctx, cliente, avances, correr };
}

describe('turno: transmite la llamada que escribe la respuesta', () => {
  it('lo transmitido crece por oraciones y el texto final lo continúa', async () => {
    const { cliente, avances, correr } = await prepararTurno([
      texto(`Con gusto le ayudo. La página queda en ${LANDING}, pago único. ¿Qué negocio tiene?`),
    ]);
    const r = await correr();
    expect(r.estado).toBe('ok');
    expect(cliente.transmitidas).toEqual([true]);
    expect(avances).toEqual(['Con gusto le ayudo.', `Con gusto le ayudo. La página queda en ${LANDING}, pago único.`]);
    expect(r.texto.startsWith(avances.at(-1) ?? '∅')).toBe(true);
  });

  it('el texto que precede a una herramienta se retira antes de ejecutarla', async () => {
    const { avances, correr } = await prepararTurno([
      {
        bloques: [
          { type: 'text', text: 'Déjeme buscarle un trabajo. ' },
          { type: 'tool_use', id: 'p1', name: 'mostrar_proyectos', input: { proyecto: 'shopi' } },
        ],
      },
      texto('Mire este trabajo de Omar. Es una tienda real.'),
    ]);
    const r = await correr();
    expect(avances).toEqual(['Déjeme buscarle un trabajo.', '', 'Mire este trabajo de Omar.']);
    expect(r.texto.startsWith('Mire este trabajo de Omar.')).toBe(true);
  });

  it('una cifra rechazada en el texto completo retira lo transmitido antes de regenerar', async () => {
    const { cliente, avances, correr } = await prepararTurno([
      texto('Le cuento el precio. Cuesta $ 9.876.543 con todo.'),
      texto(`Le cuento el precio. La página queda en ${LANDING}, pago único.`),
    ]);
    const r = await correr();
    expect(r.estado).toBe('ok');
    // Tras la cifra rechazada la regeneración no transmite: el texto entero llega con `contenido`.
    expect(avances).toEqual(['Le cuento el precio.', '']);
    expect(cliente.transmitidas).toEqual([true, false]);
    expect(r.texto).toContain(LANDING);
  });

  it('con un regalo concedido en el turno la llamada final no transmite: la frase del regalo puede ir delante', async () => {
    const REGALO = `Primer mes de mantenimiento, que vale ${formatoCop(PRECIOS_COP.mantenimiento.min)}`;
    const { ctx, cliente, avances, correr } = await prepararTurno(
      [
        herramienta('aplicar_concesion', { tipo: 'regalo', producto: 'landing' }),
        texto('Con eso queda todo listo. ¿Seguimos?'),
      ],
      'Me parece caro, ¿no hay algo que pueda hacer?',
    );
    await ctx.repo.actualizar(ctx.conv.id, { quotedService: 'landing', quotedPriceCop: PRECIOS_COP.landing.min });
    ctx.conv.quotedService = 'landing';
    ctx.conv.quotedPriceCop = PRECIOS_COP.landing.min;
    const r = await correr();
    expect(r.texto.startsWith(`Regalo de Omar, sin cambiar el precio: ${REGALO}.`)).toBe(true);
    expect(cliente.transmitidas).toEqual([true, false]);
    expect(avances).toEqual([]);
  });
});

const NDJSON = { accept: `${TIPO_NDJSON}, text/plain;q=0.5` };
let n = 0;
const ipNueva = () => `198.51.103.${++n}`;

function compuerta(): { abierta: Promise<void>; abrir: () => void } {
  let abrir = () => undefined as void;
  const abierta = new Promise<void>((r) => {
    abrir = r;
  });
  return { abierta, abrir };
}

/** Lector incremental del flujo NDJSON. */
function lectorDeEventos(r: Response) {
  if (!r.body) throw new Error('sin cuerpo');
  const lector = r.body.getReader();
  const dec = new TextDecoder();
  const leidos: EventoBot[] = [];
  let bufer = '';
  let terminado = false;
  return {
    leidos,
    async hasta(condicion: (es: EventoBot[]) => boolean): Promise<void> {
      while (!condicion(leidos)) {
        if (terminado) throw new Error(`el flujo terminó sin cumplir la condición: ${JSON.stringify(leidos)}`);
        const { done, value } = await lector.read();
        if (done) {
          terminado = true;
          continue;
        }
        bufer += dec.decode(value, { stream: true });
        let k = bufer.indexOf('\n');
        while (k !== -1) {
          const e = leerLineaNdjson(bufer.slice(0, k));
          if (e) leidos.push(e);
          bufer = bufer.slice(k + 1);
          k = bufer.indexOf('\n');
        }
      }
    },
  };
}

/** Lo que el visitante ve al final: aplica `texto` y `reiniciar` en orden. */
const pantalla = (es: EventoBot[]): string =>
  es.reduce((v, e) => (e.t === 'reiniciar' ? '' : e.t === 'texto' ? v + e.v : v), '');
const hayFin = (es: EventoBot[]) => es.some((e) => e.t === 'fin');

describe('manejador NDJSON: el visitante lee mientras el modelo escribe', () => {
  it('el primer texto sale antes de que termine la llamada al modelo y la pantalla acaba igual a lo guardado', async () => {
    const pausa = compuerta();
    const dep = crearDependencias({
      cliente: crearClienteFalso([
        { bloques: [{ type: 'text', text: `Con gusto le ayudo. La página queda en ${LANDING}, pago único. ¿Qué negocio tiene?` }], pausa: pausa.abierta },
      ]),
      conMantenerVivo: true,
    });
    const r = await manejarChat(peticion(cuerpoValido('Quiero una página'), { ip: ipNueva(), ...NDJSON }), dep);
    const lector = lectorDeEventos(r);
    await lector.hasta((es) => es.some((e) => e.t === 'texto'));
    expect(pantalla(lector.leidos)).toBe('Con gusto le ayudo.');
    expect(hayFin(lector.leidos)).toBe(false);

    pausa.abrir();
    await lector.hasta(hayFin);
    await Promise.all(dep.tareas);
    const guardado = dep.repo.mensajes.filter((m) => m.role === 'assistant').at(-1)?.content;
    expect(pantalla(lector.leidos)).toBe(guardado);
    expect(lector.leidos.some((e) => e.t === 'reiniciar')).toBe(false);
  });

  it('si el texto final no continúa lo transmitido llega `reiniciar` y la pantalla acaba igual a lo guardado', async () => {
    const dep = crearDependencias({
      cliente: crearClienteFalso([
        { bloques: [{ type: 'text', text: 'Con gusto le ayudo. Y algo más' }], fallaTrasTexto: new TypeError('se cortó la red') },
      ]),
      conMantenerVivo: true,
    });
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const r = await manejarChat(peticion(cuerpoValido('Quiero una página'), { ip: ipNueva(), ...NDJSON }), dep);
      const lector = lectorDeEventos(r);
      await lector.hasta(hayFin);
      await Promise.all(dep.tareas);
      const tipos = lector.leidos.map((e) => e.t);
      expect(tipos.indexOf('texto')).toBeLessThan(tipos.indexOf('reiniciar'));
      const guardado = dep.repo.mensajes.filter((m) => m.role === 'assistant').at(-1)?.content;
      expect(pantalla(lector.leidos)).toBe(guardado);
      expect(lector.leidos.at(-1)).toEqual({ t: 'fin', estado: 'respaldo' });
    } finally {
      error.mockRestore();
    }
  });
});

describe('cliente del chat: `reiniciar`', () => {
  it('la línea se reconoce', () => {
    expect(leerLineaNdjson('{"t":"reiniciar"}')).toEqual({ t: 'reiniciar' });
  });

  it('el reductor quita el mensaje en curso y el siguiente trozo lo vuelve a crear', () => {
    let s = chatReducer(chatInicial(), { tipo: 'enviar', texto: 'Hola', idUsuario: 'u1', idAsistente: 'a1' });
    s = chatReducer(s, { tipo: 'token', texto: 'Texto que se retira.' });
    s = chatReducer(s, { tipo: 'reiniciar' });
    expect(s.estado).toBe('pensando');
    expect(s.mensajes.map((m) => m.id)).toEqual(['u1']);
    s = chatReducer(s, { tipo: 'token', texto: 'Texto nuevo.' });
    expect(s.mensajes.at(-1)).toMatchObject({ id: 'a1', rol: 'asistente', texto: 'Texto nuevo.' });
  });

  it('sin mensaje en curso `reiniciar` no cambia nada', () => {
    const s = chatReducer(chatInicial(), { tipo: 'enviar', texto: 'Hola', idUsuario: 'u1', idAsistente: 'a1' });
    expect(chatReducer(s, { tipo: 'reiniciar' })).toBe(s);
  });
});

jest.mock('@anthropic-ai/sdk', () => {
  const final = { model: 'claude-opus-5-5', content: [{ type: 'text', text: 'Hola. Bien.' }], stop_reason: 'end_turn', usage: {} };
  class Anthropic {
    static llamadas: string[] = [];
    messages = {
      create: async () => {
        Anthropic.llamadas.push('create');
        return final;
      },
      stream: (_p: unknown, opciones: { signal?: AbortSignal }) => {
        Anthropic.llamadas.push(opciones?.signal ? 'stream+signal' : 'stream');
        const oyentes: Array<(d: string) => void> = [];
        return {
          on(evento: string, f: (d: string) => void) {
            if (evento === 'text') oyentes.push(f);
            return this;
          },
          async finalMessage() {
            for (const d of ['Hola. ', 'Bien.']) oyentes.forEach((f) => f(d));
            return final;
          },
        };
      },
    };
  }
  return { __esModule: true, default: Anthropic };
});

describe('cliente real: transmite solo si se lo piden', () => {
  const params = {} as Parameters<ClienteModelo['messages']['create']>[0];
  const llamadas = () => (jest.requireMock('@anthropic-ai/sdk') as { default: { llamadas: string[] } }).default.llamadas;

  it('con `alTexto` usa el flujo del SDK, entrega cada trozo y devuelve el mensaje final', async () => {
    const trozos: string[] = [];
    const control = new AbortController();
    const r = await crearClienteAnthropic('clave-de-prueba').messages.create(params, {
      signal: control.signal,
      alTexto: (d) => trozos.push(d),
    });
    expect(trozos).toEqual(['Hola. ', 'Bien.']);
    expect(r.stop_reason).toBe('end_turn');
    expect(llamadas().at(-1)).toBe('stream+signal');
  });

  it('sin `alTexto` hace la llamada de siempre', async () => {
    await crearClienteAnthropic('clave-de-prueba').messages.create(params);
    expect(llamadas().at(-1)).toBe('create');
  });
});
