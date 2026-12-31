/**
 * `GET /api/admin/leads/list` alimenta tres desplegables y lo puede llamar un
 * `viewer`: los leads del robot (nombre, empresa) no deben salir para él.
 * Sigue siendo un array a secas, con las dos cabeceras.
 */
const mockFrom = jest.fn();
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: (...a: unknown[]) => mockFrom(...a) },
}));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...a: unknown[]) => mockRequireAdmin(...a),
}));

import { GET as listarLeads } from '@/app/api/admin/leads/list/route';

const FILTRO_ROBOT = 'source.is.null,source.neq.sales_bot';

function cadena(resultado: { data: unknown[]; error: unknown; count: number }) {
  const orRecibidos: string[] = [];
  const self: Record<string, unknown> = {};
  for (const m of ['select', 'order']) self[m] = jest.fn(() => self);
  self.or = jest.fn((filtro: string) => {
    orRecibidos.push(filtro);
    return self;
  });
  self.limit = jest.fn(() => Promise.resolve(resultado));
  return { self, orRecibidos };
}

function comoRol(role: string | null) {
  mockRequireAdmin.mockResolvedValue({
    ok: true, user: { id: 'u1' }, role, email: 'o@test.com', actor: { userId: 'u1' },
  });
}

beforeEach(() => jest.clearAllMocks());

describe('GET /api/admin/leads/list — leads del robot', () => {
  it('viewer: la consulta excluye los leads del robot', async () => {
    comoRol('viewer');
    const { self, orRecibidos } = cadena({ data: [], error: null, count: 0 });
    mockFrom.mockReturnValue(self);
    await listarLeads();
    expect(orRecibidos).toEqual([FILTRO_ROBOT]);
  });

  it('assistant y owner: no se filtra', async () => {
    for (const rol of ['assistant', 'owner']) {
      comoRol(rol);
      const { self, orRecibidos } = cadena({ data: [], error: null, count: 0 });
      mockFrom.mockReturnValue(self);
      await listarLeads();
      expect(orRecibidos).toEqual([]);
    }
  });

  it('rol nulo: falla cerrado y filtra como viewer', async () => {
    comoRol(null);
    const { self, orRecibidos } = cadena({ data: [], error: null, count: 0 });
    mockFrom.mockReturnValue(self);
    await listarLeads();
    expect(orRecibidos).toEqual([FILTRO_ROBOT]);
  });

  it('sigue devolviendo un array a secas con X-Total-Count y X-Truncated', async () => {
    comoRol('viewer');
    const filas = [{ id: 'a', name: 'Ana', company: null }];
    const { self } = cadena({ data: filas, error: null, count: 1 });
    mockFrom.mockReturnValue(self);

    const res = await listarLeads();

    expect(await res.json()).toEqual(filas);
    expect(res.headers.get('X-Total-Count')).toBe('1');
    expect(res.headers.get('X-Truncated')).toBe('false');
  });

  it('un error de la base: 500 y el log solo lleva code y message, sin details', async () => {
    comoRol('owner');
    const { self } = cadena({
      data: [],
      error: {
        code: '23505',
        message: 'fallo',
        details: 'Key (email)=(a@b.co) already exists',
      },
      count: 0,
    });
    mockFrom.mockReturnValue(self);
    const espia = jest.spyOn(console, 'error').mockImplementation(() => undefined);

    const res = await listarLeads();

    expect(res.status).toBe(500);
    expect(JSON.stringify(espia.mock.calls)).not.toContain('a@b.co');
    expect(JSON.stringify(espia.mock.calls)).toContain('23505');
    espia.mockRestore();
  });
});
