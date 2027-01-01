/**
 * `PATCH /api/admin/leads/[id]/industry`: valida el uuid y el cuerpo, responde
 * 404 si el lead no existe (sin auditoría) y no filtra mensajes internos.
 */
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: jest.fn() },
}));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));

const mockAudit = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/admin/audit', () => ({
  writeAuditLog: (...args: unknown[]) => mockAudit(...args),
}));

import { NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { PATCH } from '@/app/api/admin/leads/[id]/industry/route';

const mockFrom = supabaseServer.from as jest.Mock;
const ID = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';

function peticion(cuerpo: unknown) {
  return new NextRequest(`http://localhost/api/admin/leads/${ID}/industry`, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(cuerpo),
  });
}
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function respuestaUpdate(resultado: { data: unknown; error: unknown }) {
  const selectSpy = jest.fn().mockResolvedValue(resultado);
  mockFrom.mockReturnValue({
    update: () => ({ eq: () => ({ select: selectSpy }) }),
  });
  return selectSpy;
}

let errorSpy: jest.SpyInstance;
beforeEach(() => {
  mockFrom.mockReset();
  mockAudit.mockClear();
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockRequireAdmin.mockResolvedValue({
    ok: true,
    actor: { userId: 'u1', email: 'owner@test.com', role: 'owner' },
  });
});
afterEach(() => errorSpy.mockRestore());

describe('PATCH /api/admin/leads/[id]/industry', () => {
  it('id que no es uuid: 400 sin tocar la base', async () => {
    const res = await PATCH(peticion({ industry: 'Salud' }), ctx('no-es-uuid'));
    expect(res.status).toBe(400);
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it.each([
    ['vacía', { industry: '' }],
    ['solo espacios', { industry: '   ' }],
    ['de más de 80 caracteres', { industry: 'x'.repeat(81) }],
    ['ausente', {}],
    ['no es texto', { industry: 5 }],
  ])('industria %s: 400 «Datos inválidos»', async (_n, cuerpo) => {
    const res = await PATCH(peticion(cuerpo), ctx(ID));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe('Datos inválidos');
    expect(mockFrom).not.toHaveBeenCalled();
  });

  it('lead inexistente: 404 y sin auditoría', async () => {
    respuestaUpdate({ data: [], error: null });
    const res = await PATCH(peticion({ industry: 'Salud' }), ctx(ID));
    expect(res.status).toBe(404);
    expect((await res.json()).error).toBe('Lead no encontrado');
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('lead existente: 200, recorta la industria y audita', async () => {
    const update = jest.fn().mockReturnValue({
      eq: () => ({ select: () => Promise.resolve({ data: [{ id: ID }], error: null }) }),
    });
    mockFrom.mockReturnValue({ update });
    const res = await PATCH(peticion({ industry: '  Salud  ' }), ctx(ID));
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ industry: 'Salud' });
    expect(mockAudit).toHaveBeenCalledTimes(1);
  });

  it('error de la base: pasa por respuestaErrorBd, sin el mensaje crudo', async () => {
    respuestaUpdate({ data: null, error: { code: '23505', message: 'tabla secreta_x' } });
    const res = await PATCH(peticion({ industry: 'Salud' }), ctx(ID));
    expect(res.status).toBe(409);
    expect(JSON.stringify(await res.json())).not.toContain('secreta_x');
  });

  it('excepción inesperada: 500 genérico sin error.message', async () => {
    mockFrom.mockImplementation(() => {
      throw new Error('conexión a db-interna-7 rechazada');
    });
    const res = await PATCH(peticion({ industry: 'Salud' }), ctx(ID));
    expect(res.status).toBe(500);
    const cuerpo = await res.json();
    expect(cuerpo.error).toBe('Error interno del servidor');
    expect(JSON.stringify(cuerpo)).not.toContain('db-interna-7');
  });
});
