/**
 * `messages.attachments`: las tarjetas del mensaje del asistente. Repositorio (insert), memoria y detalle del
 * admin (select), con el camino normal y con la columna ausente (la migración se aplica a mano, y la vista previa
 * y el merge corren contra la misma base antes de que exista).
 */
import { detalleConversacion } from '@/lib/bot/admin';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { crearRepositorioSupabase } from '@/lib/bot/repositorio';
import { crearRepositorioMemoria } from '@/lib/bot/repositorioMemoria';
import type { Tarjeta } from '@/lib/bot/tarjetas';

import { nuevaConversacion } from '../helpers/bot';
import { crearDbAdminFalsa, type Tablas } from '../helpers/dbBotAdmin';
import { crearDbFalsa, type OpcionesDbFalsa, type TablasFalsas } from '../helpers/dbFalsa';

const PROYECTO: Tarjeta = {
  tipo: 'proyecto',
  id: 'enfermeria-roxana',
  titulo: 'Roxana Enfermera',
  descripcion: 'Página personal con servicios y contacto.',
  demo: 'https://ejemplo.test/roxana',
};

const ADVERTENCIA = '[bot] messages.attachments no existe: mensaje guardado sin tarjetas';

describe('guardarMensaje (Supabase): attachments', () => {
  function armar(opciones: OpcionesDbFalsa = {}) {
    const tablas: TablasFalsas = { messages: [] };
    return { tablas, repo: crearRepositorioSupabase(crearDbFalsa(tablas, opciones)) };
  }

  it('con tarjetas las guarda en attachments, de una vez', async () => {
    const intentos: NonNullable<OpcionesDbFalsa['intentos']> = [];
    const { tablas, repo } = armar({ intentos });
    await repo.guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'Mire.', tarjetas: [PROYECTO] });
    expect(tablas.messages).toHaveLength(1);
    expect(tablas.messages[0].attachments).toEqual([PROYECTO]);
    expect(intentos).toHaveLength(1);
  });

  it('sin tarjetas (ausentes o vacías) ni nombra la columna', async () => {
    const intentos: NonNullable<OpcionesDbFalsa['intentos']> = [];
    const { tablas, repo } = armar({ intentos, columnasAusentes: ['attachments'] });
    await repo.guardarMensaje({ conversacionId: 'C1', role: 'user', content: 'hola' });
    await repo.guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'a', tarjetas: [] });
    expect(tablas.messages).toHaveLength(2);
    expect(tablas.messages.every((m) => !('attachments' in m))).toBe(true);
    expect(intentos.every((i) => !i.columnas.includes('attachments'))).toBe(true);
  });

  it.each(['PGRST204', '42703'])('columna ausente en el insert (%s): reintenta una vez sin attachments y avisa', async (codigo) => {
    const tablas: TablasFalsas = { messages: [] };
    const llamadas: Array<Record<string, unknown>> = [];
    const db = {
      from: () => ({
        insert: async (fila: Record<string, unknown>) => {
          llamadas.push(fila);
          if ('attachments' in fila) return { error: { code: codigo } };
          tablas.messages.push(fila);
          return { error: null };
        },
      }),
    } as unknown as Parameters<typeof crearRepositorioSupabase>[0];
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await crearRepositorioSupabase(db).guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'Mire.', tarjetas: [PROYECTO] });
      expect(llamadas).toHaveLength(2);
      expect('attachments' in llamadas[1]).toBe(false);
      expect(tablas.messages).toHaveLength(1);
      expect(tablas.messages[0]).toMatchObject({ content: 'Mire.', role: 'assistant' });
      expect(aviso).toHaveBeenCalledWith(ADVERTENCIA);
    } finally {
      aviso.mockRestore();
    }
  });

  it('columna ausente en el insert (doble de la base): el mensaje queda guardado sin tarjetas', async () => {
    const intentos: NonNullable<OpcionesDbFalsa['intentos']> = [];
    const { tablas, repo } = armar({ intentos, columnasAusentes: ['attachments'] });
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await repo.guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'Mire.', tarjetas: [PROYECTO] });
      expect(tablas.messages).toHaveLength(1);
      expect('attachments' in tablas.messages[0]).toBe(false);
      expect(intentos.map((i) => i.ok)).toEqual([false, true]);
      expect(aviso).toHaveBeenCalledTimes(1);
    } finally {
      aviso.mockRestore();
    }
  });

  it('otro error del insert no se reintenta: se relanza solo con el código', async () => {
    const llamadas: unknown[] = [];
    const db = {
      from: () => ({
        insert: async (fila: unknown) => {
          llamadas.push(fila);
          return { error: { code: '23503', message: 'detalle del esquema' } };
        },
      }),
    } as unknown as Parameters<typeof crearRepositorioSupabase>[0];
    const promesa = crearRepositorioSupabase(db).guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'x', tarjetas: [PROYECTO] });
    await expect(promesa).rejects.toThrow('bot-db guardarMensaje: 23503');
    expect(llamadas).toHaveLength(1);
  });

  it('si el reintento sin la columna también falla, relanza ese error', async () => {
    const db = {
      from: () => ({
        insert: async (fila: Record<string, unknown>) => ({ error: { code: 'attachments' in fila ? 'PGRST204' : '23503' } }),
      }),
    } as unknown as Parameters<typeof crearRepositorioSupabase>[0];
    const aviso = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    try {
      await expect(
        crearRepositorioSupabase(db).guardarMensaje({ conversacionId: 'C1', role: 'assistant', content: 'x', tarjetas: [PROYECTO] }),
      ).rejects.toThrow('bot-db guardarMensaje: 23503');
    } finally {
      aviso.mockRestore();
    }
  });
});

describe('guardarMensaje (memoria): tarjetas', () => {
  it('las guarda tal cual', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: 'Mire.', tarjetas: [PROYECTO] });
    expect(repo.mensajes[0].tarjetas).toEqual([PROYECTO]);
  });

  it('el historial sigue siendo solo role y content', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: 'hola' });
    await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: 'Mire.', tarjetas: [PROYECTO] });
    expect(await repo.historial(conv.id, 10)).toEqual([
      { role: 'user', content: 'hola' },
      { role: 'assistant', content: 'Mire.' },
    ]);
  });
});

describe('detalleConversacion: tarjetas de cada mensaje', () => {
  const ID = '11111111-1111-4111-8111-111111111111';
  const tablas = (extra: Record<string, unknown> = {}): Tablas => ({
    conversations: [
      {
        id: ID,
        session_id: 's-1',
        variant: VARIANTE_BOT,
        language: 'es',
        bot_status: 'open',
        temperature: 'cold',
        created_at: '2026-03-01T10:00:00.000Z',
        last_activity_at: '2026-03-01T10:00:00.000Z',
      },
    ],
    messages: [
      { id: 'm1', conversation_id: ID, role: 'user', content: 'hola', created_at: '2026-03-01T10:01:00.000Z' },
      { id: 'm2', conversation_id: ID, role: 'assistant', content: 'Mire.', created_at: '2026-03-01T10:02:00.000Z', ...extra },
    ],
    leads: [],
  });

  it('lee las tarjetas con leerTarjetas; sin attachments, un arreglo vacío', async () => {
    const d = await detalleConversacion(crearDbAdminFalsa(tablas({ attachments: [PROYECTO] })), ID);
    expect(d).not.toBeNull();
    expect(d!.mensajes.map((m) => m.tarjetas)).toEqual([[], [PROYECTO]]);
  });

  it('lo que no es una tarjeta válida se omite sin lanzar', async () => {
    const d = await detalleConversacion(
      crearDbAdminFalsa(tablas({ attachments: [{ tipo: 'proyecto' }, 'basura', PROYECTO, { ...PROYECTO }] })),
      ID,
    );
    expect(d!.mensajes[1].tarjetas).toEqual([PROYECTO]);
    const raro = await detalleConversacion(crearDbAdminFalsa(tablas({ attachments: 'no es un arreglo' })), ID);
    expect(raro!.mensajes[1].tarjetas).toEqual([]);
  });

  it('el select pide attachments', async () => {
    const selects: NonNullable<Parameters<typeof crearDbAdminFalsa>[1]>['selects'] = [];
    await detalleConversacion(crearDbAdminFalsa(tablas(), { columnasAusentes: ['no_existe'], selects }), ID);
    const deMensajes = selects.filter((s) => s.tabla === 'messages');
    expect(deMensajes).toHaveLength(1);
    expect(deMensajes[0].columnas).toContain('attachments');
  });

  it.each(['42703', 'PGRST204'])('columna ausente en el select (%s): repite sin la columna y no falla', async (codigo) => {
    const selects: NonNullable<Parameters<typeof crearDbAdminFalsa>[1]>['selects'] = [];
    const d = await detalleConversacion(
      crearDbAdminFalsa(tablas({ attachments: [PROYECTO] }), { columnasAusentes: ['attachments'], codigoColumnaAusente: codigo, selects }),
      ID,
    );
    expect(d).not.toBeNull();
    expect(selects.filter((s) => s.tabla === 'messages').map((s) => s.ok)).toEqual([false, true]);
    expect(d!.mensajes.map((m) => m.content)).toEqual(['hola', 'Mire.']);
    expect(d!.mensajes.every((m) => m.tarjetas.length === 0)).toBe(true);
  });

  it('columna ausente en el select (doble de la base): repite sin la columna y el detalle sale sin tarjetas', async () => {
    const selects: NonNullable<Parameters<typeof crearDbAdminFalsa>[1]>['selects'] = [];
    const d = await detalleConversacion(
      crearDbAdminFalsa(tablas({ attachments: [PROYECTO] }), { columnasAusentes: ['attachments'], selects }),
      ID,
    );
    expect(d).not.toBeNull();
    expect(selects.filter((s) => s.tabla === 'messages').map((s) => s.ok)).toEqual([false, true]);
    expect(d!.mensajes.map((m) => m.tarjetas)).toEqual([[], []]);
    expect(d!.mensajes.map((m) => m.content)).toEqual(['hola', 'Mire.']);
  });

  it('otro error del select de mensajes se relanza sin reintentar', async () => {
    const consultas: NonNullable<Parameters<typeof crearDbAdminFalsa>[1]>['consultas'] = [];
    await expect(detalleConversacion(crearDbAdminFalsa(tablas(), { fallar: ['messages'], consultas }), ID)).rejects.toThrow(/bot-db/);
    expect(consultas.filter((c) => c.tabla === 'messages')).toHaveLength(1);
  });
});
