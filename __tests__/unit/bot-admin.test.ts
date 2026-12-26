/** Bandeja del admin: listado, detalle, lectura y borrado, sobre un Supabase falso en memoria. */
import {
  borrarConversacion,
  contarNoLeidas,
  detalleConversacion,
  listarConversaciones,
  listarNoLeidasRecientes,
  marcarLeida,
  POR_PAGINA_MAXIMO,
  RECORTE_ULTIMO_MENSAJE,
} from '@/lib/bot/admin';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { crearDbAdminFalsa, type Fila, type Tablas } from '../helpers/dbBotAdmin';

const ID_1 = '11111111-1111-4111-8111-111111111111';
const ID_2 = '22222222-2222-4222-8222-222222222222';
const ID_3 = '33333333-3333-4333-8333-333333333333';
const ID_VIEJA = '44444444-4444-4444-8444-444444444444';
const ID_NO_EXISTE = '99999999-9999-4999-8999-999999999999';

function conv(id: string, extra: Fila = {}): Fila {
  return {
    id,
    session_id: `s-${id}`,
    variant: VARIANTE_BOT,
    language: 'es',
    bot_status: 'open',
    temperature: 'cold',
    business_type: null,
    read_at: null,
    created_at: '2026-03-01T10:00:00.000Z',
    updated_at: '2026-03-01T10:00:00.000Z',
    last_activity_at: '2026-03-01T10:00:00.000Z',
    visitor_name: null,
    visitor_phone: null,
    visitor_email: null,
    ...extra,
  };
}
const msg = (conversation_id: string, role: string, content: string, created_at: string): Fila => ({
  conversation_id,
  role,
  content,
  created_at,
});

describe('listarConversaciones', () => {
  const base = (): Tablas => ({
    conversations: [
      conv(ID_1, { last_activity_at: '2026-03-03T10:00:00.000Z', temperature: 'hot', bot_status: 'with_contact', visitor_name: 'Ana', business_type: 'Tienda' }),
      conv(ID_2, { last_activity_at: '2026-03-02T10:00:00.000Z', temperature: 'warm', read_at: '2026-03-02T11:00:00.000Z' }),
      conv(ID_3, { last_activity_at: '2026-03-01T10:00:00.000Z', updated_at: '2026-03-05T10:00:00.000Z', bot_status: 'escalated' }),
      conv(ID_VIEJA, { variant: 'A', last_activity_at: '2026-03-04T10:00:00.000Z' }),
    ],
    messages: [
      msg(ID_1, 'user', 'Hola, quiero una tienda', '2026-03-03T09:00:00.000Z'),
      msg(ID_1, 'assistant', 'Claro, ¿qué vende?', '2026-03-03T09:01:00.000Z'),
      msg(ID_2, 'user', 'Precio?', '2026-03-02T09:00:00.000Z'),
      msg(ID_2, 'assistant', 'Desde 211.000', '2026-03-02T09:01:00.000Z'),
      msg(ID_3, 'user', 'Necesito hablar con Omar', '2026-03-01T09:00:00.000Z'),
      msg(ID_VIEJA, 'user', 'chat viejo', '2026-03-04T09:00:00.000Z'),
    ],
  });
  const opts = { pagina: 1, porPagina: 25 };

  it('solo conversaciones del bot, por última actividad: abrir una (updated_at) no la sube', async () => {
    const r = await listarConversaciones(crearDbAdminFalsa(base()), opts);
    expect(r.filas.map((f) => f.id)).toEqual([ID_1, ID_2, ID_3]);
    expect(r.total).toBe(3);
  });

  it('mapea los campos y toma el último mensaje de cualquier rol', async () => {
    const r = await listarConversaciones(crearDbAdminFalsa(base()), opts);
    expect(r.filas[0]).toEqual({
      id: ID_1,
      botStatus: 'with_contact',
      temperature: 'hot',
      businessType: 'Tienda',
      visitorName: 'Ana',
      ultimoMensaje: 'Claro, ¿qué vende?',
      ultimoMensajeAt: '2026-03-03T09:01:00.000Z',
      noLeida: true,
      createdAt: '2026-03-01T10:00:00.000Z',
    });
  });

  it('recorta el último mensaje a 140 caracteres', async () => {
    const t = base();
    t.messages.push(msg(ID_1, 'assistant', 'x'.repeat(500), '2026-03-03T09:05:00.000Z'));
    const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
    expect(RECORTE_ULTIMO_MENSAJE).toBe(140);
    expect(r.filas[0].ultimoMensaje).toHaveLength(140);
    expect(r.filas[0].ultimoMensaje?.endsWith('…')).toBe(true);
  });

  it('un mensaje de exactamente 140 caracteres no se recorta', async () => {
    const t = base();
    t.messages.push(msg(ID_1, 'assistant', 'y'.repeat(140), '2026-03-03T09:05:00.000Z'));
    const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
    expect(r.filas[0].ultimoMensaje).toBe('y'.repeat(140));
  });

  it('sin mensajes: último mensaje nulo', async () => {
    const t: Tablas = { conversations: [conv(ID_1)], messages: [] };
    const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
    expect(r.filas[0]).toMatchObject({ ultimoMensaje: null, ultimoMensajeAt: null });
  });

  describe('no leída', () => {
    it('read_at vacío: no leída', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), opts);
      expect(r.filas.find((f) => f.id === ID_1)?.noLeida).toBe(true);
    });

    it('leída después del último mensaje del cliente: leída (aunque el bot respondiera antes)', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), opts);
      expect(r.filas.find((f) => f.id === ID_2)?.noLeida).toBe(false);
    });

    it('un mensaje del bot posterior a la lectura NO la vuelve no leída', async () => {
      const t = base();
      t.messages.push(msg(ID_2, 'assistant', 'otra respuesta', '2026-03-02T12:00:00.000Z'));
      const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
      expect(r.filas.find((f) => f.id === ID_2)?.noLeida).toBe(false);
    });

    it('un mensaje del cliente posterior a la lectura la vuelve no leída', async () => {
      const t = base();
      t.messages.push(msg(ID_2, 'user', 'sigo aquí', '2026-03-02T12:00:00.000Z'));
      const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
      expect(r.filas.find((f) => f.id === ID_2)?.noLeida).toBe(true);
    });

    it('noLeidas cuenta toda la bandeja, no solo la página ni el filtro', async () => {
      const t = base();
      t.messages.push(msg(ID_2, 'user', 'sigo aquí', '2026-03-02T12:00:00.000Z'));
      const r = await listarConversaciones(crearDbAdminFalsa(t), { pagina: 1, porPagina: 1, estado: 'escalated' });
      expect(r.filas).toHaveLength(1);
      expect(r.noLeidas).toBe(3); // las tres sin leer: ID_2 volvió a escribir tras su lectura
    });

    it('noLeidas cuenta todas, también más de 200 leídas a las que el cliente volvió a escribir', async () => {
      const t: Tablas = { conversations: [], messages: [] };
      for (let i = 0; i < 250; i++) {
        const id = `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`;
        t.conversations.push(conv(id, { read_at: '2026-03-02T10:00:00.000Z' }));
        t.messages.push(msg(id, 'user', 'volví', '2026-03-02T11:00:00.000Z'));
      }
      const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
      expect(r.noLeidas).toBe(250);
    });

    it('noLeidas = 0 cuando todo está leído', async () => {
      const t = base();
      for (const c of t.conversations) c.read_at = '2026-03-09T00:00:00.000Z';
      const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
      expect(r.noLeidas).toBe(0);
    });

    it('no cuenta las conversaciones del chat viejo', async () => {
      const t: Tablas = { conversations: [conv(ID_VIEJA, { variant: 'A' })], messages: [] };
      const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
      expect(r).toMatchObject({ filas: [], total: 0, noLeidas: 0 });
    });
  });

  describe('filtros', () => {
    it('por estado', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { ...opts, estado: 'escalated' });
      expect(r.filas.map((f) => f.id)).toEqual([ID_3]);
      expect(r.total).toBe(1);
    });

    it('por temperatura', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { ...opts, temperatura: 'warm' });
      expect(r.filas.map((f) => f.id)).toEqual([ID_2]);
    });

    it('estado y temperatura a la vez', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { ...opts, estado: 'with_contact', temperatura: 'warm' });
      expect(r.filas).toEqual([]);
      expect(r.total).toBe(0);
    });

    it('valores no válidos se ignoran (no filtran ni llegan a la consulta)', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), {
        ...opts,
        estado: "open' or 1=1" as never,
        temperatura: 'ardiente' as never,
      });
      expect(r.filas).toHaveLength(3);
    });
  });

  describe('paginación', () => {
    it('segunda página y total global', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { pagina: 2, porPagina: 2 });
      expect(r.filas.map((f) => f.id)).toEqual([ID_3]);
      expect(r.total).toBe(3);
    });

    it('página fuera de rango: vacía con el total real', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { pagina: 9, porPagina: 25 });
      expect(r.filas).toEqual([]);
      expect(r.total).toBe(3);
    });

    it('página y tamaño absurdos se acotan', async () => {
      const r = await listarConversaciones(crearDbAdminFalsa(base()), { pagina: -4, porPagina: 10_000 });
      expect(r.filas).toHaveLength(3);
    });
  });

  it('no hace una consulta por conversación: el último mensaje de la página llega en una sola RPC', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    await listarConversaciones(crearDbAdminFalsa(base(), { consultas }), opts);
    expect(consultas.filter((c) => c.tabla === 'rpc:bot_ultimos_mensajes')).toHaveLength(1);
    // Ni la lista ni el conteo de no leídas leen la tabla de mensajes.
    expect(consultas.filter((c) => c.tabla === 'messages')).toHaveLength(0);
  });

  it('conversaciones largas: cada una conserva su último mensaje aunque la página sume miles de mensajes', async () => {
    const t: Tablas = { conversations: [], messages: [] };
    for (let i = 0; i < 25; i++) {
      const id = `${String(i).padStart(8, '0')}-0000-4000-8000-000000000000`;
      t.conversations.push(conv(id, { last_activity_at: `2026-03-01T10:${String(i).padStart(2, '0')}:00.000Z` }));
      for (let j = 0; j < 60; j++) {
        const at = `2026-03-01T09:${String(j).padStart(2, '0')}:00.000Z`;
        t.messages.push(msg(id, j % 2 ? 'assistant' : 'user', `c${i}-m${j}`, at));
      }
    }
    const r = await listarConversaciones(crearDbAdminFalsa(t), opts);
    expect(r.filas).toHaveLength(25);
    for (const f of r.filas) expect(f.ultimoMensaje).toMatch(/-m59$/);
  });

  it('error de la base: lanza sin filtrar el detalle', async () => {
    await expect(listarConversaciones(crearDbAdminFalsa(base(), { fallar: ['conversations'] }), opts)).rejects.toThrow(/^bot-db \w+: XX000$/);
  });
});

describe('detalleConversacion', () => {
  const tablas = (): Tablas => ({
    conversations: [
      conv(ID_1, {
        bot_status: 'with_contact',
        temperature: 'hot',
        visitor_name: 'Ana',
        visitor_phone: '3001112233',
        quoted_service: 'landing',
        quoted_price_cop: 211000,
        read_at: null,
        summary: 'Resumen',
        business_type: 'Tienda',
      }),
      conv(ID_VIEJA, { variant: 'A' }),
    ],
    messages: [
      msg(ID_1, 'assistant', 'segundo', '2026-03-01T10:02:00.000Z'),
      msg(ID_1, 'user', 'primero', '2026-03-01T10:01:00.000Z'),
      msg(ID_2, 'user', 'de otra', '2026-03-01T10:01:00.000Z'),
    ],
    leads: [{ id: 'L1', status: 'contacted', conversation_id: ID_1 }],
  });

  it('devuelve la conversación en camelCase, los mensajes en orden y el lead', async () => {
    const d = await detalleConversacion(crearDbAdminFalsa(tablas()), ID_1);
    expect(d).not.toBeNull();
    expect(d!.conversacion).toMatchObject({
      id: ID_1,
      botStatus: 'with_contact',
      temperature: 'hot',
      visitorName: 'Ana',
      visitorPhone: '3001112233',
      quotedService: 'landing',
      quotedPriceCop: 211000,
      businessType: 'Tienda',
      readAt: null,
      summary: 'Resumen',
      ultimaActividad: '2026-03-01T10:00:00.000Z',
      noLeida: true,
      ultimoMensajeClienteAt: '2026-03-01T10:01:00.000Z',
    });
    expect(d!.conversacion).not.toHaveProperty('updatedAt');
    expect(d!.mensajes).toEqual([
      { role: 'user', content: 'primero', createdAt: '2026-03-01T10:01:00.000Z', tarjetas: [] },
      { role: 'assistant', content: 'segundo', createdAt: '2026-03-01T10:02:00.000Z', tarjetas: [] },
    ]);
    expect(d!.lead).toEqual({ id: 'L1', status: 'contacted' });
  });

  it('leída después del último mensaje del cliente: noLeida false', async () => {
    const t = tablas();
    t.conversations[0].read_at = '2026-03-01T11:00:00.000Z';
    expect((await detalleConversacion(crearDbAdminFalsa(t), ID_1))!.conversacion.noLeida).toBe(false);
  });

  it('sin lead enlazado: lead nulo', async () => {
    const t = tablas();
    t.leads = [];
    expect((await detalleConversacion(crearDbAdminFalsa(t), ID_1))!.lead).toBeNull();
  });

  it.each(['no-es-uuid', '', "1' or '1'='1", '../etc/passwd'])('id no válido (%s): nulo y sin consultar', async (id) => {
    const consultas: { tabla: string; modo: string }[] = [];
    expect(await detalleConversacion(crearDbAdminFalsa(tablas(), { consultas }), id)).toBeNull();
    expect(consultas).toHaveLength(0);
  });

  it('no existe: nulo', async () => {
    expect(await detalleConversacion(crearDbAdminFalsa(tablas()), ID_NO_EXISTE)).toBeNull();
  });

  it('una conversación del chat viejo no se muestra en la bandeja del bot', async () => {
    expect(await detalleConversacion(crearDbAdminFalsa(tablas()), ID_VIEJA)).toBeNull();
  });

  it('error de la base: lanza', async () => {
    await expect(detalleConversacion(crearDbAdminFalsa(tablas(), { fallar: ['messages'] }), ID_1)).rejects.toThrow(/bot-db/);
  });
});

describe('marcarLeida', () => {
  it('guarda read_at con la hora actual solo en esa conversación', async () => {
    const t: Tablas = { conversations: [conv(ID_1), conv(ID_2)] };
    const antes = Date.now();
    await marcarLeida(crearDbAdminFalsa(t), ID_1);
    const leida = Date.parse(String(t.conversations[0].read_at));
    expect(leida).toBeGreaterThanOrEqual(antes);
    expect(t.conversations[1].read_at).toBeNull();
  });

  it('ya leída y sin mensajes nuevos del cliente: no escribe (abrirla no dispara otro evento de Realtime)', async () => {
    const leida = '2026-03-02T10:00:00.000Z';
    const t: Tablas = {
      conversations: [conv(ID_1, { read_at: leida })],
      messages: [msg(ID_1, 'user', 'hola', '2026-03-02T09:00:00.000Z'), msg(ID_1, 'assistant', 'hola', '2026-03-02T11:00:00.000Z')],
    };
    await marcarLeida(crearDbAdminFalsa(t), ID_1);
    expect(t.conversations[0].read_at).toBe(leida);
  });

  it('leída, pero el cliente escribió después: vuelve a marcarla', async () => {
    const t: Tablas = {
      conversations: [conv(ID_1, { read_at: '2026-03-02T10:00:00.000Z' })],
      messages: [msg(ID_1, 'user', 'sigo aquí', '2026-03-02T11:00:00.000Z')],
    };
    await marcarLeida(crearDbAdminFalsa(t), ID_1, '2026-03-02T11:00:00.000Z');
    expect(t.conversations[0].read_at).toBe('2026-03-02T11:00:00.000Z');
    expect(t.conversations[0].no_leida).toBe(false);
  });

  it('usa la hora de la base, no el reloj de la aplicación: con el reloj atrasado no queda sin leer para siempre', async () => {
    // El último mensaje del cliente lleva la hora de la base, «en el futuro» para este reloj.
    const futuro = new Date(Date.now() + 60 * 60_000).toISOString();
    const t: Tablas = { conversations: [conv(ID_1)], messages: [msg(ID_1, 'user', 'hola', futuro)] };
    await marcarLeida(crearDbAdminFalsa(t), ID_1, futuro);
    expect(t.conversations[0].no_leida).toBe(false);
  });

  it('un mensaje que llega después de lo que se vio sigue sin leer', async () => {
    const t: Tablas = {
      conversations: [conv(ID_1)],
      messages: [msg(ID_1, 'user', 'visto', '2026-03-02T10:00:00.000Z'), msg(ID_1, 'user', 'nuevo', '2026-03-02T10:00:05.000Z')],
    };
    await marcarLeida(crearDbAdminFalsa(t), ID_1, '2026-03-02T10:00:00.000Z');
    expect(t.conversations[0].no_leida).toBe(true);
  });

  it('vistoHasta no es una fecha: usa la hora actual', async () => {
    const t: Tablas = { conversations: [conv(ID_1)] };
    const antes = Date.now();
    await marcarLeida(crearDbAdminFalsa(t), ID_1, 'no-es-fecha');
    expect(Date.parse(String(t.conversations[0].read_at))).toBeGreaterThanOrEqual(antes);
  });

  it('id no válido: no toca nada', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    await marcarLeida(crearDbAdminFalsa({ conversations: [conv(ID_1)] }, { consultas }), 'x');
    expect(consultas).toHaveLength(0);
  });

  it('no marca conversaciones del chat viejo', async () => {
    const t: Tablas = { conversations: [conv(ID_VIEJA, { variant: 'A' })] };
    await marcarLeida(crearDbAdminFalsa(t), ID_VIEJA);
    expect(t.conversations[0].read_at).toBeNull();
  });

  it('error de la base: lanza', async () => {
    await expect(marcarLeida(crearDbAdminFalsa({}, { fallar: ['conversations'] }), ID_1)).rejects.toThrow(/bot-db/);
  });
});

describe('borrarConversacion', () => {
  const tablas = (): Tablas => ({
    conversations: [conv(ID_1), conv(ID_2), conv(ID_VIEJA, { variant: 'A' })],
    messages: [msg(ID_1, 'user', 'hola', '2026-03-01T10:00:00.000Z')],
    leads: [
      { id: 'L1', status: 'new', conversation_id: ID_1 },
      { id: 'L2', status: 'new', conversation_id: ID_2 },
    ],
  });

  it('borra la conversación y sus mensajes, conserva el lead sin enlace y avisa que tenía lead', async () => {
    const t = tablas();
    const r = await borrarConversacion(crearDbAdminFalsa(t), ID_1);
    expect(r).toEqual({ existia: true, teniaLead: true });
    expect(t.conversations.map((c) => c.id)).toEqual([ID_2, ID_VIEJA]);
    expect(t.messages).toHaveLength(0);
    expect(t.leads).toHaveLength(2);
    expect(t.leads.find((l) => l.id === 'L1')?.conversation_id).toBeNull();
    expect(t.leads.find((l) => l.id === 'L2')?.conversation_id).toBe(ID_2);
  });

  it('sin lead: borra y teniaLead es false', async () => {
    const t = tablas();
    t.leads = [];
    expect(await borrarConversacion(crearDbAdminFalsa(t), ID_1)).toEqual({ existia: true, teniaLead: false });
  });

  it('un solo DELETE y ningún UPDATE de leads: el desenlace lo hace la base en la misma sentencia (on delete set null)', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    await borrarConversacion(crearDbAdminFalsa(tablas(), { consultas }), ID_1);
    expect(consultas.filter((c) => c.modo === 'delete')).toEqual([{ tabla: 'conversations', modo: 'delete' }]);
    expect(consultas.filter((c) => c.tabla === 'leads' && c.modo !== 'select')).toHaveLength(0);
  });

  it('dos borrados seguidos: el segundo dice que ya no existía', async () => {
    const t = tablas();
    const db = crearDbAdminFalsa(t);
    expect((await borrarConversacion(db, ID_1)).existia).toBe(true);
    expect(await borrarConversacion(db, ID_1)).toEqual({ existia: false, teniaLead: false });
  });

  it('no existe: no toca los leads', async () => {
    const t = tablas();
    expect(await borrarConversacion(crearDbAdminFalsa(t), ID_NO_EXISTE)).toEqual({ existia: false, teniaLead: false });
    expect(t.leads.every((l) => l.conversation_id !== null)).toBe(true);
  });

  it('no borra conversaciones del chat viejo', async () => {
    const t = tablas();
    expect(await borrarConversacion(crearDbAdminFalsa(t), ID_VIEJA)).toEqual({ existia: false, teniaLead: false });
    expect(t.conversations).toHaveLength(3);
  });

  it('id no válido: no consulta', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    expect(await borrarConversacion(crearDbAdminFalsa(tablas(), { consultas }), 'x')).toEqual({ existia: false, teniaLead: false });
    expect(consultas).toHaveLength(0);
  });

  it('si no se pueden consultar los leads, no borra la conversación', async () => {
    const t = tablas();
    await expect(borrarConversacion(crearDbAdminFalsa(t, { fallar: ['leads'] }), ID_1)).rejects.toThrow(/bot-db/);
    expect(t.conversations.map((c) => c.id)).toContain(ID_1);
  });
});

describe('listarNoLeidasRecientes', () => {
  const LEIDA = '2026-03-10T00:00:00.000Z';
  const base = (): Tablas => ({
    conversations: [
      conv(ID_1, { last_activity_at: '2026-03-03T10:00:00.000Z', bot_status: 'with_contact', visitor_name: 'Ana' }),
      conv(ID_2, { last_activity_at: '2026-03-02T10:00:00.000Z', read_at: LEIDA }),
      conv(ID_3, { last_activity_at: '2026-03-05T10:00:00.000Z', bot_status: 'escalated' }),
      conv(ID_VIEJA, { variant: 'A', last_activity_at: '2026-03-09T10:00:00.000Z' }),
    ],
  });

  it('solo devuelve las del bot y sin leer: una leída y una de otra variante quedan fuera', async () => {
    const r = await listarNoLeidasRecientes(crearDbAdminFalsa(base()), 10);
    expect(r.map((c) => c.id).sort()).toEqual([ID_1, ID_3].sort());
  });

  it('ordena por última actividad descendente y respeta el tope', async () => {
    const db = crearDbAdminFalsa(base());
    expect((await listarNoLeidasRecientes(db, 10)).map((c) => c.id)).toEqual([ID_3, ID_1]);
    expect((await listarNoLeidasRecientes(db, 1)).map((c) => c.id)).toEqual([ID_3]);
  });

  it('acota un tope raro: 0 y NaN dan al menos una, 9999 no pasa del máximo', async () => {
    const muchas: Tablas = {
      conversations: Array.from({ length: POR_PAGINA_MAXIMO + 5 }, (_, i) =>
        conv(`00000000-0000-4000-8000-${String(i).padStart(12, '0')}`, {
          last_activity_at: new Date(Date.UTC(2026, 2, 1, 0, i)).toISOString(),
        }),
      ),
    };
    const db = crearDbAdminFalsa(muchas);
    expect(await listarNoLeidasRecientes(db, 0)).toHaveLength(1);
    expect(await listarNoLeidasRecientes(db, Number.NaN)).toHaveLength(1);
    expect(await listarNoLeidasRecientes(db, 9999)).toHaveLength(POR_PAGINA_MAXIMO);
  });

  it('mapea los cuatro campos; bot_status ausente es open', async () => {
    const t: Tablas = {
      conversations: [
        conv(ID_1, { bot_status: 'with_contact', visitor_name: 'Cliente Uno', last_activity_at: '2026-03-03T10:00:00.000Z' }),
        conv(ID_2, { bot_status: undefined, last_activity_at: '2026-03-02T10:00:00.000Z' }),
      ],
    };
    expect(await listarNoLeidasRecientes(crearDbAdminFalsa(t), 5)).toEqual([
      { id: ID_1, botStatus: 'with_contact', visitorName: 'Cliente Uno', ultimaActividad: '2026-03-03T10:00:00.000Z' },
      { id: ID_2, botStatus: 'open', visitorName: null, ultimaActividad: '2026-03-02T10:00:00.000Z' },
    ]);
  });

  it('descarta filas sin id de tipo texto', async () => {
    const t: Tablas = { conversations: [conv(ID_1), { ...conv(ID_2), id: 7 }] };
    expect((await listarNoLeidasRecientes(crearDbAdminFalsa(t), 5)).map((c) => c.id)).toEqual([ID_1]);
  });

  it('un error de la base rechaza solo con el código', async () => {
    await expect(listarNoLeidasRecientes(crearDbAdminFalsa(base(), { fallar: ['conversations'] }), 5)).rejects.toThrow(
      /^bot-db listarNoLeidasRecientes: XX000$/,
    );
  });

  it('contarNoLeidas exportada coincide con listarConversaciones().noLeidas', async () => {
    const db = crearDbAdminFalsa(base());
    expect(await contarNoLeidas(db)).toBe(2);
    expect(await contarNoLeidas(db)).toBe((await listarConversaciones(db, { pagina: 1, porPagina: 25 })).noLeidas);
  });
});
