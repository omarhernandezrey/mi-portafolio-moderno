/**
 * Correo a Omar por el robot de ventas: solo contacto guardado y escalado, sin repetidos, con tope de 3
 * por conversación, texto del visitante escapado y marca fuera de producción. Todo inyectado, sin red.
 */
import type { DatosAviso, EntornoAviso, EventoAviso } from '@/lib/bot/avisos';
import {
  EVENTO_CORREO_CONTACTO,
  EVENTO_CORREO_CUPO,
  EVENTO_CORREO_ESCALADO,
  EVENTOS_CON_CORREO,
  MAX_CORREOS_POR_CONVERSACION,
  MAX_MENSAJES_CORREO,
  crearAvisarOmarCorreo,
  formatearAvisoCorreo,
  type CorreoAviso,
} from '@/lib/bot/avisosCorreo';
import { normalizarHistorial, type ConversacionBot, type MensajeHistorial } from '@/lib/bot/repositorio';

const URL_ADMIN = 'https://sitio.example.com/admin';

function conversacion(parcial: Partial<ConversacionBot> = {}): ConversacionBot {
  return {
    id: 'conv-1',
    sessionId: 's',
    variante: 'sales_bot',
    idioma: 'es',
    botStatus: 'with_contact',
    temperature: 'hot',
    quotedService: 'landing',
    quotedPriceCop: 300_000,
    businessType: null,
    giftGivenAt: null,
    giftDescription: null,
    discountGivenAt: null,
    discountPriceCop: null,
    consentAt: '2026-03-10T15:00:00.000Z',
    visitorName: 'Ana Pérez',
    visitorPhone: '3000000000',
    visitorEmail: 'ana@example.com',
    tokensIn: 0,
    tokensOut: 0,
    costUsd: 0,
    ...parcial,
  } as ConversacionBot;
}

/** Dobles de `reclamar` / `liberar` que imitan la restricción única `(event, dedupe_key)`. */
function crearMarcas() {
  const filas = new Set<string>();
  const llamadas: string[] = [];
  return {
    filas,
    llamadas,
    reclamar: jest.fn(async (evento: string, clave: string) => {
      llamadas.push(`reclamar ${evento} ${clave}`);
      const k = `${evento}|${clave}`;
      if (filas.has(k)) return false;
      filas.add(k);
      return true;
    }),
    liberar: jest.fn(async (evento: string, clave: string) => {
      llamadas.push(`liberar ${evento} ${clave}`);
      filas.delete(`${evento}|${clave}`);
    }),
  };
}

function armar(
  opciones: {
    conv?: ConversacionBot | null;
    historial?: MensajeHistorial[];
    secreto?: string;
    entorno?: EntornoAviso;
    enviar?: (c: CorreoAviso) => Promise<{ sent: boolean; reason?: string }>;
    marcas?: ReturnType<typeof crearMarcas>;
  } = {},
) {
  const marcas = opciones.marcas ?? crearMarcas();
  const enviados: CorreoAviso[] = [];
  let convActual = opciones.conv === undefined ? conversacion() : opciones.conv;
  const buscarPorId = jest.fn(async () => convActual);
  // Como los repositorios reales: los últimos `limite` mensajes, ya normalizados (empieza en el visitante).
  const historial = jest.fn(async (_id: string, limite: number) =>
    normalizarHistorial((opciones.historial ?? [{ role: 'user' as const, content: 'hola' }]).slice(-limite)),
  );
  const pendientes: Array<Promise<void>> = [];
  const avisar = crearAvisarOmarCorreo({
    repo: { buscarPorId, historial },
    enviar:
      opciones.enviar ??
      (async (c) => {
        enviados.push(c);
        return { sent: true };
      }),
    programar: (tarea) => void pendientes.push(tarea()),
    reclamar: marcas.reclamar,
    liberar: marcas.liberar,
    secreto: () => opciones.secreto ?? 'secreto-de-prueba',
    urlAdmin: URL_ADMIN,
    entorno: () => opciones.entorno ?? 'produccion',
  });
  const disparar = async (evento: EventoAviso, datos: Partial<DatosAviso> = {}) => {
    await avisar(evento, { conversacionId: 'conv-1', ...datos });
    await Promise.all(pendientes.splice(0));
  };
  return {
    disparar,
    enviados,
    marcas,
    buscarPorId,
    historial,
    cambiarConversacion: (c: ConversacionBot | null) => {
      convActual = c;
    },
  };
}

beforeEach(() => {
  jest.spyOn(console, 'info').mockImplementation(() => undefined);
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

describe('qué eventos mandan correo', () => {
  it('solo contacto_guardado y escalado', () => {
    expect([...EVENTOS_CON_CORREO].sort()).toEqual(['contacto_guardado', 'escalado']);
    expect(MAX_CORREOS_POR_CONVERSACION).toBe(3);
    expect(MAX_MENSAJES_CORREO).toBe(40);
  });

  it.each(['contacto_guardado', 'escalado'] as const)('%s: se envía un correo', async (evento) => {
    const t = armar();
    await t.disparar(evento, { motivo: 'quiere hablar' });
    expect(t.enviados).toHaveLength(1);
  });

  it.each(['conversacion_nueva', 'cifra_bloqueada', 'gasto_70', 'gasto_90'] as const)(
    '%s: no se envía ni se consulta nada',
    async (evento) => {
      const t = armar();
      await t.disparar(evento);
      expect(t.enviados).toHaveLength(0);
      expect(t.buscarPorId).not.toHaveBeenCalled();
      expect(t.historial).not.toHaveBeenCalled();
      expect(t.marcas.reclamar).not.toHaveBeenCalled();
    },
  );

  it('el orden de la tarea es: conversación, clave, cupo, historial, envío', async () => {
    const t = armar();
    await t.disparar('contacto_guardado');
    expect(t.marcas.llamadas[0]).toMatch(new RegExp(`^reclamar ${EVENTO_CORREO_CONTACTO} conv-1:`));
    expect(t.marcas.llamadas[1]).toBe(`reclamar ${EVENTO_CORREO_CUPO} conv-1:1`);
    expect(t.historial).toHaveBeenCalledWith('conv-1', expect.any(Number));
  });
});

describe('sin repetidos', () => {
  it('los mismos datos dos veces: un solo correo', async () => {
    const t = armar();
    await t.disparar('contacto_guardado');
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(1);
  });

  it('el celular corregido sale como otro correo', async () => {
    const t = armar();
    await t.disparar('contacto_guardado');
    t.cambiarConversacion(conversacion({ visitorPhone: '3000000001' }));
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(2);
  });

  it('el correo añadido sale como otro correo', async () => {
    const t = armar({ conv: conversacion({ visitorEmail: null }) });
    await t.disparar('contacto_guardado');
    t.cambiarConversacion(conversacion({ visitorEmail: 'ana@example.com' }));
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(2);
  });

  it('el mismo correo con otra capitalización o el celular con formato no cuenta como cambio', async () => {
    const t = armar();
    await t.disparar('contacto_guardado');
    t.cambiarConversacion(conversacion({ visitorEmail: 'ANA@Example.com', visitorPhone: '300 000 0000' }));
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(1);
  });

  it('escalado: uno por conversación', async () => {
    const t = armar();
    await t.disparar('escalado', { motivo: 'a' });
    await t.disparar('escalado', { motivo: 'b' });
    expect(t.enviados).toHaveLength(1);
    expect([...t.marcas.filas].some((f) => f === `${EVENTO_CORREO_ESCALADO}|conv-1:escalado`)).toBe(true);
  });

  it('la clave no contiene el celular ni el correo y cambia con el secreto', async () => {
    const a = armar({ secreto: 'uno' });
    const b = armar({ secreto: 'dos' });
    await a.disparar('contacto_guardado');
    await b.disparar('contacto_guardado');
    const claveA = a.marcas.llamadas[0];
    const claveB = b.marcas.llamadas[0];
    expect(claveA).not.toBe(claveB);
    for (const c of [claveA, claveB]) {
      expect(c).not.toContain('3000000000');
      expect(c).not.toContain('ana@example.com');
      expect(c).toMatch(/conv-1:[0-9a-f]{64}$/);
    }
  });

  it('sin secreto: un correo de contacto por conversación', async () => {
    const t = armar({ secreto: '' });
    await t.disparar('contacto_guardado');
    t.cambiarConversacion(conversacion({ visitorPhone: '3000000001' }));
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(1);
    expect(t.marcas.llamadas[0]).toBe(`reclamar ${EVENTO_CORREO_CONTACTO} conv-1:sin-secreto`);
  });
});

describe('tope por conversación', () => {
  it('el cuarto correo no sale y su clave queda liberada', async () => {
    const t = armar();
    for (const tel of ['3000000001', '3000000002', '3000000003']) {
      t.cambiarConversacion(conversacion({ visitorPhone: tel }));
      await t.disparar('contacto_guardado');
    }
    expect(t.enviados).toHaveLength(3);
    t.cambiarConversacion(conversacion({ visitorPhone: '3000000004' }));
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(3);
    const reclamadaYLiberada = t.marcas.llamadas.at(-1);
    expect(reclamadaYLiberada).toMatch(new RegExp(`^liberar ${EVENTO_CORREO_CONTACTO} conv-1:`));
    // Con la clave liberada, no queda ninguna fila de aviso de la cuarta tanda.
    expect([...t.marcas.filas].filter((f) => f.startsWith(EVENTO_CORREO_CONTACTO)).length).toBe(3);
  });

  it('escalado también gasta cupo', async () => {
    const t = armar();
    await t.disparar('escalado');
    expect([...t.marcas.filas]).toContain(`${EVENTO_CORREO_CUPO}|conv-1:1`);
  });
});

describe('fallos', () => {
  it('envío con sent:false: libera clave y cupo, y el reintento sí envía', async () => {
    let falla = true;
    const t = armar({
      enviar: async () => (falla ? { sent: false, reason: 'x' } : { sent: true }),
    });
    await t.disparar('contacto_guardado');
    expect(t.marcas.filas.size).toBe(0);
    falla = false;
    await t.disparar('contacto_guardado');
    expect(t.marcas.filas.size).toBe(2);
  });

  it('envío que lanza: libera las marcas, no se propaga y el reintento envía', async () => {
    let lanza = true;
    const enviados: CorreoAviso[] = [];
    const t = armar({
      enviar: async (c) => {
        if (lanza) throw new Error('boom');
        enviados.push(c);
        return { sent: true };
      },
    });
    await expect(t.disparar('escalado')).resolves.toBeUndefined();
    expect(t.marcas.filas.size).toBe(0);
    lanza = false;
    await t.disparar('escalado');
    expect(enviados).toHaveLength(1);
  });

  it('reclamar que lanza: no se propaga y no se envía', async () => {
    const marcas = crearMarcas();
    marcas.reclamar.mockRejectedValue(new Error('db caída'));
    const t = armar({ marcas });
    await expect(t.disparar('contacto_guardado')).resolves.toBeUndefined();
    expect(t.enviados).toHaveLength(0);
  });

  it('conversación inexistente: no se envía ni se reclama nada', async () => {
    const t = armar({ conv: null });
    await t.disparar('contacto_guardado');
    expect(t.enviados).toHaveLength(0);
    expect(t.marcas.reclamar).not.toHaveBeenCalled();
  });

  it('los registros no llevan datos personales', async () => {
    const t = armar();
    await t.disparar('contacto_guardado');
    const todo = JSON.stringify([
      (console.info as jest.Mock).mock.calls,
      (console.warn as jest.Mock).mock.calls,
      (console.error as jest.Mock).mock.calls,
    ]);
    expect(todo).toContain('correo contacto_guardado enviado');
    expect(todo).not.toContain('Ana');
    expect(todo).not.toContain('3000000000');
  });
});

describe('formato del correo', () => {
  const op = (entorno?: EntornoAviso) => ({ urlAdmin: URL_ADMIN, entorno });
  const datos = { conversacionId: 'conv-1' };

  it('asunto de contacto y de escalado, sin emojis ni saltos', () => {
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [], op());
    expect(c.asunto).toBe('Robot de ventas: datos de contacto de Ana Pérez');
    const e = formatearAvisoCorreo('escalado', { ...datos, motivo: 'm' }, conversacion(), [], op());
    expect(e.asunto).toBe('Robot de ventas: Ana Pérez pide hablar con usted');
  });

  it('quita los caracteres de formato invisibles: la inversión U+202E no altera el asunto', () => {
    const nombre = `Ana\u202EPerez`;
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion({ visitorName: nombre }), [], op());
    expect(c.asunto).not.toContain('\u202E');
    expect(c.asunto).toBe('Robot de ventas: datos de contacto de AnaPerez');
  });

  it('una URL partida con U+200B se desactiva igual que sin el carácter y no queda rastro en el HTML', () => {
    const msg = (m: string): MensajeHistorial[] => [{ role: 'user', content: `visite ${m} ya` }];
    const limpia = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), msg('https://ejemplo.test/x'), op());
    const partida = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), msg('ht\u200Btps://ejemplo.test/x'), op());
    expect(partida.html).not.toContain('\u200B');
    expect(partida.html).not.toMatch(/https?:\/\/ejemplo/);
    expect(partida.html).toBe(limpia.html);
    expect(partida.texto).toBe(limpia.texto);
  });

  it('sin nombre: «un visitante»', () => {
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion({ visitorName: null }), [], op());
    expect(c.asunto).toBe('Robot de ventas: datos de contacto de un visitante');
  });

  it('nombre larguísimo con saltos de línea: una sola línea y recortado', () => {
    const nombre = `Ana\r\nBcc: x@example.com ${'Larga '.repeat(30)}`;
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion({ visitorName: nombre }), [], op());
    expect(c.asunto).not.toMatch(/[\r\n]/);
    expect(c.asunto.length).toBeLessThanOrEqual(75);
    expect(c.asunto.endsWith('…')).toBe(true);
  });

  it('escapa el HTML del visitante y desactiva las URL en el cuerpo y en el texto', () => {
    const historial: MensajeHistorial[] = [
      { role: 'user', content: '<script>alert(1)</script> visite https://malo.example.com/x?a=1&b=2' },
      { role: 'assistant', content: '"comillas" & <b>negrita</b>' },
    ];
    const c = formatearAvisoCorreo(
      'escalado',
      { ...datos, motivo: '<img src=x onerror=alert(1)> http://otro.example.com' },
      conversacion({ visitorName: '<i>Ana</i>' }),
      historial,
      op(),
    );
    expect(c.html).not.toContain('<script>');
    expect(c.html).not.toContain('<img');
    expect(c.html).not.toContain('<b>negrita');
    expect(c.html).not.toContain('<i>Ana');
    expect(c.html).toContain('&lt;script&gt;');
    expect(c.html).not.toMatch(/https?:\/\/malo/);
    expect(c.html).toContain('hxxps://malo[.]example[.]com');
    expect(c.texto).not.toMatch(/https?:\/\/(malo|otro)/);
    // Los únicos enlaces son el del panel y el de WhatsApp.
    const hrefs = [...c.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1]);
    expect(hrefs).toHaveLength(2);
    expect(hrefs[0]).toMatch(/^https:\/\/wa\.me\/573000000000\?text=/);
    expect(hrefs[1]).toBe(`${URL_ADMIN}/bot/conv-1`);
  });

  it('sin celular válido no hay enlace de WhatsApp, solo el del panel', () => {
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion({ visitorPhone: 'no-es-celular' }), [], op());
    expect([...c.html.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual([`${URL_ADMIN}/bot/conv-1`]);
  });

  it('incluye contacto, resumen, motivo, conversación marcada y enlace al panel en HTML y en texto', () => {
    const c = formatearAvisoCorreo(
      'escalado',
      { ...datos, motivo: 'quiere hablar ya' },
      conversacion(),
      [
        { role: 'user', content: 'hola' },
        { role: 'assistant', content: 'buenas' },
      ],
      op(),
    );
    for (const parte of ['Ana Pérez', '3000000000', 'ana@example.com', 'Servicio cotizado', 'quiere hablar ya', 'Visitante', 'Robot', 'hola', 'buenas']) {
      expect(c.html).toContain(parte);
      expect(c.texto).toContain(parte);
    }
    expect(c.texto).toContain(`${URL_ADMIN}/bot/conv-1`);
    expect(c.texto).not.toContain('<');
  });

  it('muestra como mucho 40 mensajes (los últimos) y recorta los larguísimos', () => {
    const historial: MensajeHistorial[] = Array.from({ length: 55 }, (_, i) => ({
      role: i % 2 === 0 ? 'user' : 'assistant',
      content: `mensaje-numero-${i}`,
    }));
    const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), historial, op());
    expect(c.texto).not.toContain('mensaje-numero-14 ');
    expect(c.texto).not.toMatch(/mensaje-numero-14$/m);
    expect(c.texto).toContain('mensaje-numero-54');
    expect(c.texto).toContain('mensaje-numero-15');
    expect((c.texto.match(/mensaje-numero-/g) ?? []).length).toBe(40);

    const largo = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [{ role: 'user', content: 'x'.repeat(20_000) }], op());
    expect(largo.html.length).toBeLessThan(6_000);
    expect(largo.html).toContain('…');
  });

  it('replyTo: solo con un correo válido de una sola dirección', () => {
    const ok = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [], op());
    expect(ok.replyTo).toBe('ana@example.com');
    for (const malo of ['a@b.c\nBcc: x@example.com', 'a@b.c, d@e.f', 'sin-arroba', 'a b@c.de', `${'a'.repeat(250)}@b.cd`, '']) {
      const c = formatearAvisoCorreo('contacto_guardado', datos, conversacion({ visitorEmail: malo }), [], op());
      expect(c.replyTo).toBeUndefined();
    }
  });

  it('marca de entorno: en vista previa y desarrollo al inicio del asunto y del cuerpo; en producción nada', () => {
    const prod = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [], op('produccion'));
    const sin = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [], op());
    expect(prod).toEqual(sin);
    expect(prod.asunto).not.toContain('[');
    expect(prod.texto).not.toContain('[vista previa]');
    const vp = formatearAvisoCorreo('contacto_guardado', datos, conversacion(), [], op('vista-previa'));
    expect(vp.asunto.startsWith('[vista previa] ')).toBe(true);
    expect(vp.texto.startsWith('[vista previa]')).toBe(true);
    expect(vp.html).toContain('[vista previa]');
    const dev = formatearAvisoCorreo('escalado', datos, conversacion(), [], op('desarrollo'));
    expect(dev.asunto.startsWith('[desarrollo] ')).toBe(true);
    expect(dev.texto.startsWith('[desarrollo]')).toBe(true);
  });
});

describe('conversación más larga de lo que cabe en el correo', () => {
  /** Conversación guardada: empieza el visitante y se alternan los turnos. */
  const guardados = (n: number): MensajeHistorial[] =>
    Array.from({ length: n }, (_, i) => ({ role: i % 2 === 0 ? 'user' : 'assistant', content: `mensaje-numero-${i};` }));
  const ROTULO = `(últimos ${MAX_MENSAJES_CORREO} mensajes)`;

  it('si cabe entera no dice que esté recortada', async () => {
    const t = armar({ historial: guardados(MAX_MENSAJES_CORREO) });
    await t.disparar('contacto_guardado');
    expect(t.enviados[0].texto).not.toContain('últimos');
    expect(t.enviados[0].html).not.toContain('últimos');
    expect(t.enviados[0].texto).toContain('mensaje-numero-0;');
  });

  // 60 termina en el robot y 61 en el visitante: según la paridad, el más viejo que llega es del robot
  // y el historial lo descarta; el rótulo tiene que salir igual.
  it.each([MAX_MENSAJES_CORREO + 1, 60, 61])('con %i mensajes guardados avisa de que solo van los últimos', async (n) => {
    const t = armar({ historial: guardados(n) });
    await t.disparar('contacto_guardado');
    const c = t.enviados[0];
    expect(c.texto).toContain(ROTULO);
    expect(c.html).toContain(ROTULO);
    expect((c.texto.match(/mensaje-numero-/g) ?? []).length).toBe(MAX_MENSAJES_CORREO);
    expect(c.texto).toContain(`mensaje-numero-${n - 1};`);
    expect(c.texto).not.toContain(`mensaje-numero-${n - MAX_MENSAJES_CORREO - 1};`);
  });

  // Un turno que falló deja dos mensajes seguidos del visitante, y el historial los fusiona en uno:
  // las filas leídas dejan de coincidir con los mensajes mostrados. El rótulo no puede depender de esa cuenta.
  it.each([60, 61])('con %i mensajes y un turno fallido en medio sigue avisando del recorte', async (n) => {
    const filas = guardados(n);
    filas.splice(n - 10, 0, { role: filas[n - 11].role, content: 'mensaje-repetido;' });
    const t = armar({ historial: filas });
    await t.disparar('contacto_guardado');
    expect(t.enviados[0].texto).toContain(ROTULO);
    expect(t.enviados[0].html).toContain(ROTULO);
    expect(t.enviados[0].texto).toContain('mensaje-repetido;');
  });
});
