/**
 * requireAdmin: el owner debe estar en aal2 cuando tiene un factor MFA
 * verificado (segunda barrera; el middleware no cubre todas las rutas).
 */
const mockGetUser = jest.fn();
const mockFrom = jest.fn();
const mockGetAal = jest.fn();

jest.mock('@/lib/supabase/server', () => ({
  createClient: jest.fn(async () => ({
    auth: { getUser: mockGetUser, mfa: { getAuthenticatorAssuranceLevel: mockGetAal } },
    from: mockFrom,
  })),
}));

jest.mock('@/config/env', () => ({
  serverEnv: { ADMIN_ALLOWED_EMAILS: 'owner@test.com,asst@test.com' },
  clientEnv: {},
}));

import { requireAdmin } from '@/lib/admin/auth';
import { limpiarCacheDeRoles } from '@/lib/admin/roleCache';

function mockSesion(role: string, email = 'owner@test.com') {
  mockGetUser.mockResolvedValue({ data: { user: { id: 'u1', email } } });
  mockFrom.mockReturnValue({
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: { role }, error: null }),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  limpiarCacheDeRoles();
});

describe('requireAdmin + MFA', () => {
  it('owner aal1 con factor pendiente (nextLevel aal2) → 403', async () => {
    mockSesion('owner');
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    const r = await requireAdmin('owner');
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.response.status).toBe(403);
      expect(await r.response.json()).toEqual({ error: 'Completa la verificación en dos pasos' });
    }
  });

  it('owner aal2/aal2 → ok', async () => {
    mockSesion('owner');
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal2', nextLevel: 'aal2' }, error: null });
    expect((await requireAdmin('owner')).ok).toBe(true);
  });

  it('owner aal1/aal1 (sin factor) → ok', async () => {
    mockSesion('owner');
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal1' }, error: null });
    expect((await requireAdmin('owner')).ok).toBe(true);
  });

  it('owner con error al leer AAL → 403 (falla en cerrado)', async () => {
    mockSesion('owner');
    mockGetAal.mockResolvedValue({ data: null, error: { message: 'boom' } });
    const r = await requireAdmin('owner');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(403);
  });

  it('owner cuando AAL lanza → 403 (falla en cerrado)', async () => {
    mockSesion('owner');
    mockGetAal.mockRejectedValue(new Error('red'));
    const r = await requireAdmin('owner');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.response.status).toBe(403);
  });

  it('assistant aal1/aal2 → ok y no consulta AAL', async () => {
    mockSesion('assistant', 'asst@test.com');
    mockGetAal.mockResolvedValue({ data: { currentLevel: 'aal1', nextLevel: 'aal2' }, error: null });
    expect((await requireAdmin('viewer')).ok).toBe(true);
    expect(mockGetAal).not.toHaveBeenCalled();
  });
});
