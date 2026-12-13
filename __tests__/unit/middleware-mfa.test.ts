/**
 * Middleware y MFA (T-19 + revisión de la fase 6 del bot): un `owner` con un
 * factor enrolado y la sesión aún en aal1 no pasa ni a las páginas ni a la
 * API del panel. Sin factor enrolado (nextLevel aal1) no se le exige nada.
 */
type Aal = { currentLevel: 'aal1' | 'aal2'; nextLevel: 'aal1' | 'aal2' };

const estado: { rol: string | null; aal: Aal } = {
  rol: 'owner',
  aal: { currentLevel: 'aal1', nextLevel: 'aal1' },
};

jest.mock('@supabase/ssr', () => ({
  createServerClient: () => ({
    auth: {
      getUser: async () => ({ data: { user: { id: 'u-1', email: 'admin@example.com' } } }),
      mfa: { getAuthenticatorAssuranceLevel: async () => ({ data: estado.aal, error: null }) },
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
  resolverRolDeUsuario: async () => estado.rol,
}));

import { NextRequest } from 'next/server';
import { middleware } from '@/middleware';

const peticion = (ruta: string, method = 'GET') => new NextRequest(`http://localhost${ruta}`, { method });

beforeEach(() => {
  estado.rol = 'owner';
  estado.aal = { currentLevel: 'aal1', nextLevel: 'aal1' };
});

describe('middleware: MFA del owner', () => {
  it('owner sin factor enrolado: la API del bot pasa', async () => {
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'PATCH'));
    expect(r.status).toBe(200);
  });

  it('owner con factor enrolado y sesión aal1: la API responde 403 en JSON', async () => {
    estado.aal = { currentLevel: 'aal1', nextLevel: 'aal2' };
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'PATCH'));
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: 'Completa la verificación en dos pasos' });
  });

  it('owner con factor enrolado y sesión aal1: una página redirige al desafío', async () => {
    estado.aal = { currentLevel: 'aal1', nextLevel: 'aal2' };
    const r = await middleware(peticion('/admin/bot'));
    expect(r.status).toBe(307);
    expect(r.headers.get('location')).toBe('http://localhost/admin/mfa-challenge');
  });

  it('la página del desafío no se redirige a sí misma', async () => {
    estado.aal = { currentLevel: 'aal1', nextLevel: 'aal2' };
    const r = await middleware(peticion('/admin/mfa-challenge'));
    expect(r.headers.get('location')).toBeNull();
  });

  it('owner con la sesión en aal2: la API pasa', async () => {
    estado.aal = { currentLevel: 'aal2', nextLevel: 'aal2' };
    const r = await middleware(peticion('/api/admin/bot/ajustes', 'PATCH'));
    expect(r.status).toBe(200);
  });

  it('assistant: no se le pide MFA', async () => {
    estado.rol = 'assistant';
    estado.aal = { currentLevel: 'aal1', nextLevel: 'aal2' };
    const r = await middleware(peticion('/api/admin/bot/conversaciones/x', 'DELETE'));
    expect(r.status).toBe(200);
  });
});
