/**
 * Middleware: las escrituras (POST, PUT, PATCH, DELETE) a /api/admin y
 * /api/tickets con una cabecera `Origin` de otro host se rechazan con 403
 * antes de consultar la sesión. Sin `Origin` pasan; las lecturas no se tocan.
 */
const getUser = jest.fn(async () => ({ data: { user: { id: 'u-1', email: 'admin@example.com' } } }));

jest.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: () => getUser(),
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({
          data: { currentLevel: 'aal1', nextLevel: 'aal1' },
          error: null,
        }),
      },
    },
    from: () => ({}),
  }),
}));
jest.mock('next-intl/middleware', () => () => jest.fn());
jest.mock('@/i18n/routing', () => ({ routing: {} }));
jest.mock('@/config/env', () => ({
  serverEnv: { SUPABASE_URL: 'http://localhost', SUPABASE_ANON_KEY: 'anon', ADMIN_ALLOWED_EMAILS: 'admin@example.com' },
}));
jest.mock('@/lib/admin/roleCache', () => ({
  resolverRolDeUsuario: async () => 'owner',
}));

import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

function peticion(ruta: string, method: string, origin?: string) {
  const headers: Record<string, string> = {};
  if (origin !== undefined) headers.origin = origin;
  return new NextRequest(`http://localhost${ruta}`, { method, headers });
}

beforeEach(() => getUser.mockClear());

describe('middleware: comprobación de Origin en escrituras', () => {
  it.each(['/api/admin/bot/ajustes', '/api/tickets'])(
    'POST con Origin ajeno a %s: 403 sin consultar la sesión',
    async (ruta) => {
      const r = await middleware(peticion(ruta, 'POST', 'https://otro.example'));
      expect(r.status).toBe(403);
      expect(await r.json()).toEqual({ error: 'Origen no permitido' });
      expect(getUser).not.toHaveBeenCalled();
    }
  );

  it.each(['PUT', 'PATCH', 'DELETE'])('%s con Origin ajeno: 403', async (metodo) => {
    const r = await middleware(peticion('/api/admin/leads/x', metodo, 'https://otro.example'));
    expect(r.status).toBe(403);
  });

  it('POST con el mismo Origin: pasa', async () => {
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'POST', 'http://localhost'));
    expect(r.status).toBe(200);
  });

  it('POST sin Origin: pasa como antes', async () => {
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'POST'));
    expect(r.status).toBe(200);
  });

  it('GET con Origin ajeno: pasa', async () => {
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'GET', 'https://otro.example'));
    expect(r.status).toBe(200);
  });

  it('Origin: null o ilegible: 403', async () => {
    for (const origen of ['null', 'no es una url']) {
      const r = await middleware(peticion('/api/admin/bot/ajustes', 'POST', origen));
      expect(r.status).toBe(403);
    }
  });
});
