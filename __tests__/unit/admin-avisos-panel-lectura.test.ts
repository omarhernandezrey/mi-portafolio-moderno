/** Lectura de avisos del panel por rol, sobre el Supabase falso en memoria. */
import type { SupabaseClient } from '@supabase/supabase-js';

import { MAX_AVISOS_PANEL } from '@/lib/admin/avisosPanel';
import { leerAvisosPanel } from '@/lib/admin/avisosPanelLectura';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { crearDbAdminFalsa, type Fila, type Tablas } from '../helpers/dbBotAdmin';

const idDe = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hora = (h: number) => new Date(Date.UTC(2026, 2, 1, h)).toISOString();

function conv(n: number, extra: Fila = {}): Fila {
  return {
    id: idDe(n),
    variant: VARIANTE_BOT,
    bot_status: 'open',
    visitor_name: `Cliente ${n}`,
    read_at: null,
    created_at: hora(0),
    last_activity_at: hora(n),
    ...extra,
  };
}
function lead(n: number, extra: Fila = {}): Fila {
  return { id: idDe(100 + n), name: `Lead ${n}`, status: 'new', source: 'contact_form', created_at: hora(n), ...extra };
}

/** Un escenario con de todo: lo que cuenta y lo que no. */
function escenario(): Tablas {
  return {
    conversations: [
      conv(1, { bot_status: 'with_contact' }),
      conv(2),
      conv(3, { read_at: hora(23) }), // leída: no cuenta
      conv(4, { variant: 'A' }), // otra variante: no cuenta
    ],
    leads: [
      lead(1), // formulario
      lead(2, { source: null }), // fuente nula: cuenta como no del robot
      lead(3, { source: 'sales_bot', conversation_id: idDe(1) }), // robot: no suma a la campana
      lead(4, { status: 'contacted' }), // otro estado: no cuenta
    ],
  };
}

const conversaciones = (consultas: { tabla: string }[]) => consultas.filter((c) => c.tabla === 'conversations');

describe('leerAvisosPanel: viewer', () => {
  it('no consulta conversations, no ve el robot y sus leads no existen', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    const r = await leerAvisosPanel(crearDbAdminFalsa(escenario(), { consultas }), 'viewer');
    expect(conversaciones(consultas)).toHaveLength(0);
    expect(r.conversacionesSinLeer).toBeNull();
    expect(r.avisos.some((a) => a.tipo !== 'lead_nuevo')).toBe(false);
    expect(r.avisos.map((a) => a.clave)).toEqual([`lead:${idDe(102)}`, `lead:${idDe(101)}`]);
    expect(r.total).toBe(2);
    expect(r.leadsNuevos).toBe(2);
  });

  it('un lead con source nulo sí cuenta', async () => {
    const t: Tablas = { conversations: [], leads: [lead(1, { source: null })] };
    const r = await leerAvisosPanel(crearDbAdminFalsa(t), 'viewer');
    expect(r).toMatchObject({ total: 1, leadsNuevos: 1 });
    expect(r.avisos[0].detalle).toBe('Lead 1 · Sin dato');
  });

  it('no repite la consulta de conteo: el filtro visible es el de otras fuentes', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    await leerAvisosPanel(crearDbAdminFalsa(escenario(), { consultas }), 'viewer');
    // un conteo + una lista de leads
    expect(consultas.filter((c) => c.tabla === 'leads')).toHaveLength(2);
  });
});

describe.each(['assistant', 'owner'] as const)('leerAvisosPanel: %s', (rol) => {
  it('cuenta las conversaciones sin leer del robot y los leads de otras fuentes', async () => {
    const r = await leerAvisosPanel(crearDbAdminFalsa(escenario()), rol);
    expect(r.conversacionesSinLeer).toBe(2);
    // 2 conversaciones + 2 leads de otras fuentes: el lead del robot no suma otra vez
    expect(r.total).toBe(4);
    // el contador del menú de Leads sí incluye los `new` del robot
    expect(r.leadsNuevos).toBe(3);
    expect(r.hayMas).toBe(false);
    expect(r.avisos.map((a) => a.clave)).toEqual([
      `bot:${idDe(2)}:open`,
      `lead:${idDe(102)}`,
      `bot:${idDe(1)}:with_contact`,
      `lead:${idDe(101)}`,
    ]);
  });

  it('el lead del robot nunca está en la lista', async () => {
    const r = await leerAvisosPanel(crearDbAdminFalsa(escenario()), rol);
    expect(r.avisos.some((a) => a.clave === `lead:${idDe(103)}`)).toBe(false);
  });
});

describe('leerAvisosPanel: recorte y orden', () => {
  it('más de 8 pendientes: 8 en la lista, hayMas y total exacto', async () => {
    const t: Tablas = {
      conversations: Array.from({ length: 6 }, (_, i) => conv(i + 1)),
      leads: Array.from({ length: 6 }, (_, i) => lead(i + 1, { created_at: hora(i + 10) })),
    };
    const r = await leerAvisosPanel(crearDbAdminFalsa(t), 'owner');
    expect(r.avisos).toHaveLength(8);
    expect(r.total).toBe(12);
    expect(r.hayMas).toBe(true);
    // los 8 más recientes: los 6 leads (horas 10-15) y las 2 conversaciones más recientes (horas 6 y 5)
    expect(r.avisos.map((a) => a.clave).slice(0, 6)).toEqual([6, 5, 4, 3, 2, 1].map((n) => `lead:${idDe(100 + n)}`));
  });

  it('mezcla conversaciones y leads por fecha, la más reciente primero', async () => {
    const t: Tablas = {
      conversations: [conv(1, { last_activity_at: hora(5) }), conv(2, { last_activity_at: hora(9) })],
      leads: [lead(1, { created_at: hora(7) }), lead(2, { created_at: hora(3) })],
    };
    const r = await leerAvisosPanel(crearDbAdminFalsa(t), 'assistant');
    expect(r.avisos.map((a) => a.clave)).toEqual([
      `bot:${idDe(2)}:open`,
      `lead:${idDe(101)}`,
      `bot:${idDe(1)}:open`,
      `lead:${idDe(102)}`,
    ]);
  });
});

describe('leerAvisosPanel: errores', () => {
  it('fallo de leads: solo el código, con prefijo avisos-db', async () => {
    await expect(leerAvisosPanel(crearDbAdminFalsa(escenario(), { fallar: ['leads'] }), 'viewer')).rejects.toThrow(
      /^avisos-db \w+: XX000$/,
    );
    // Solo falla `leads`: las lecturas de conversaciones responden bien, así que tampoco para
    // quien ve el robot puede salir otro prefijo.
    await expect(leerAvisosPanel(crearDbAdminFalsa(escenario(), { fallar: ['leads'] }), 'owner')).rejects.toThrow(
      /^avisos-db \w+: XX000$/,
    );
  });

  it('fallo de conversations (rol que ve el robot): prefijo bot-db', async () => {
    await expect(leerAvisosPanel(crearDbAdminFalsa(escenario(), { fallar: ['conversations'] }), 'owner')).rejects.toThrow(
      /^bot-db \w+: XX000$/,
    );
  });

  it('el texto del error de la base nunca sale (ni para viewer ni para owner)', async () => {
    // Un `db` hecho a mano: el doble compartido solo responde `{ code }`, y así esta fuga no se vería.
    const respuesta = {
      data: null,
      count: null,
      error: { code: 'XX000', message: 'CENTINELA-MENSAJE', details: 'CENTINELA-DETALLE', hint: 'CENTINELA-PISTA' },
    };
    const cadena: unknown = new Proxy(
      {},
      {
        get: (_o, prop) =>
          prop === 'then'
            ? (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(respuesta).then(ok, ko)
            : () => cadena,
      },
    );
    const db = { from: () => cadena } as unknown as SupabaseClient;

    for (const rol of ['viewer', 'owner'] as const) {
      const error = await leerAvisosPanel(db, rol).then(
        () => null,
        (e: unknown) => e,
      );
      expect(error).toBeInstanceOf(Error);
      const mensaje = (error as Error).message;
      expect(mensaje).not.toContain('CENTINELA');
      expect(mensaje).toContain('XX000');
    }
  });
});

describe('leerAvisosPanel: lo que se le pide a la base', () => {
  it('la lista de leads nuevos se pide con los sin fecha al final y con tope', async () => {
    // El doble compartido ignora `nullsFirst`, y el recorte de `componerAvisosPanel` taparía una
    // lectura sin tope (traería todos los leads nuevos para quedarse con ocho). Ninguna de las dos
    // cosas se nota en el resultado: por eso aquí se mira la consulta misma.
    const llamadas: { tabla: string; metodo: string; args: unknown[] }[] = [];
    const respuesta = { data: [], count: 0, error: null };
    const cadenaDe = (tabla: string): unknown => {
      const cadena: unknown = new Proxy(
        {},
        {
          get: (_o, prop) =>
            prop === 'then'
              ? (ok: (v: unknown) => unknown, ko?: (e: unknown) => unknown) => Promise.resolve(respuesta).then(ok, ko)
              : (...args: unknown[]) => {
                  llamadas.push({ tabla, metodo: String(prop), args });
                  return cadena;
                },
        },
      );
      return cadena;
    };
    const db = { from: cadenaDe } as unknown as SupabaseClient;

    await leerAvisosPanel(db, 'viewer');

    const deLeads = (metodo: string) =>
      llamadas.filter((l) => l.tabla === 'leads' && l.metodo === metodo).map((l) => l.args);
    expect(deLeads('order')).toEqual([['created_at', { ascending: false, nullsFirst: false }]]);
    expect(deLeads('limit')).toEqual([[MAX_AVISOS_PANEL]]);
  });
});
