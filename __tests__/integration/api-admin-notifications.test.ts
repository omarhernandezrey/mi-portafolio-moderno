/**
 * GET /api/admin/notifications: sesión, rol, respuesta por rol, sin caché y
 * que ningún error de la base viaje al cliente ni se registre más que su código.
 */
jest.mock('@/lib/supabaseServer', () => ({ supabaseServer: { from: jest.fn() } }));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

import { GET } from '@/app/api/admin/notifications/route';
import { esAvisosPanel } from '@/lib/admin/avisosPanel';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { supabaseServer } from '@/lib/supabaseServer';
import { crearDbAdminFalsa, type Fila, type Tablas } from '../helpers/dbBotAdmin';

const mockFrom = supabaseServer.from as jest.Mock;

const idDe = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const hora = (h: number) => new Date(Date.UTC(2026, 2, 1, h)).toISOString();
const conv = (n: number, extra: Fila = {}): Fila => ({
  id: idDe(n),
  variant: VARIANTE_BOT,
  bot_status: 'open',
  visitor_name: `Cliente ${n}`,
  read_at: null,
  created_at: hora(0),
  last_activity_at: hora(n),
  ...extra,
});
const lead = (n: number, extra: Fila = {}): Fila => ({
  id: idDe(100 + n),
  name: `Lead ${n}`,
  status: 'new',
  source: 'contact_form',
  created_at: hora(n),
  ...extra,
});
const tablas = (): Tablas => ({
  conversations: [conv(1), conv(2, { read_at: hora(20) })],
  leads: [lead(1), lead(2, { source: 'sales_bot' })],
});

function usarDb(t: Tablas, consultas: { tabla: string; modo: string }[] = [], fallar: string[] = []) {
  const db = crearDbAdminFalsa(t, { consultas, fallar });
  mockFrom.mockImplementation((tabla: string) => db.from(tabla));
  return consultas;
}

function auth(role: 'owner' | 'assistant' | 'viewer' | null) {
  mockRequireAdmin.mockResolvedValue({
    ok: true,
    user: { id: 'u1' },
    role,
    email: 'usuario@example.com',
    actor: { userId: 'u1', email: 'usuario@example.com', role },
  });
}

let errores: jest.SpyInstance;
beforeEach(() => {
  jest.clearAllMocks();
  errores = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('GET /api/admin/notifications: acceso', () => {
  it('sin sesión devuelve la respuesta de requireAdmin (401) y no consulta la base', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: false, response: Response.json({ error: 'No autenticado' }, { status: 401 }) });
    const res = await GET();
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: 'No autenticado' });
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('rol insuficiente: 403', async () => {
    mockRequireAdmin.mockResolvedValue({ ok: false, response: Response.json({ error: 'Permisos insuficientes' }, { status: 403 }) });
    expect((await GET()).status).toBe(403);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it("exige el rol mínimo 'viewer'", async () => {
    auth('viewer');
    usarDb(tablas());
    await GET();
    expect(mockRequireAdmin).toHaveBeenCalledWith('viewer');
  });
});

describe('GET /api/admin/notifications: respuesta por rol', () => {
  it('viewer: 200, sin robot y sin consultas a conversations', async () => {
    auth('viewer');
    const consultas = usarDb(tablas());
    const res = await GET();
    const cuerpo = await res.json();
    expect(res.status).toBe(200);
    expect(cuerpo.conversacionesSinLeer).toBeNull();
    expect(cuerpo).toMatchObject({ total: 1, leadsNuevos: 1 });
    expect(consultas.filter((c) => c.tabla === 'conversations')).toHaveLength(0);
  });

  it('rol ausente: se responde como a un viewer (falla cerrado)', async () => {
    auth(null);
    const consultas = usarDb(tablas());
    const res = await GET();
    const cuerpo = await res.json();
    expect(res.status).toBe(200);
    expect(cuerpo.conversacionesSinLeer).toBeNull();
    expect(consultas.filter((c) => c.tabla === 'conversations')).toHaveLength(0);
  });

  it('assistant: 200 con los conteos esperados y un cuerpo que pasa esAvisosPanel', async () => {
    auth('assistant');
    usarDb(tablas());
    const res = await GET();
    const cuerpo = await res.json();
    expect(res.status).toBe(200);
    expect(cuerpo).toMatchObject({ total: 2, conversacionesSinLeer: 1, leadsNuevos: 2, hayMas: false });
    expect(esAvisosPanel(cuerpo)).toBe(true);
  });

  it('Cache-Control: no-store en el 200', async () => {
    auth('owner');
    usarDb(tablas());
    expect((await GET()).headers.get('Cache-Control')).toBe('no-store');
  });
});

describe('GET /api/admin/notifications: errores', () => {
  it('fallo de la base: 500, cuerpo genérico exacto y no-store', async () => {
    auth('owner');
    usarDb(tablas(), [], ['leads']);
    const res = await GET();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Internal Server Error' });
    expect(res.headers.get('Cache-Control')).toBe('no-store');
  });

  // Por rol: al viewer solo le fallan las lecturas de leads (`avisos-db`); a quien ve el robot le
  // gana la de conversaciones (`bot-db`). Con un solo rol, una fuga en el otro camino no se vería.
  it.each(['viewer', 'owner'] as const)('nada del error de la base viaja ni se registra, salvo su código (%s)', async (rol) => {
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
    mockFrom.mockImplementation(() => cadena);
    auth(rol);

    const res = await GET();
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('CENTINELA');

    const registrado = errores.mock.calls.flatMap((args) =>
      args.flatMap((a: unknown) => (a instanceof Error ? [String(a), a.message] : [String(a)])),
    );
    expect(registrado.length).toBeGreaterThan(0);
    for (const t of registrado) expect(t).not.toContain('CENTINELA');
    expect(registrado.join(' ')).toContain('XX000');
  });
});
