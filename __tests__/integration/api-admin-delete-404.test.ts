/**
 * DELETE de comentarios del feed, suscriptores y webhooks: si la fila no
 * existe responden 404 sin auditoría; si se borra, 200 y se audita.
 */
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: jest.fn() },
}));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
  sanitizeWebhook: (x: unknown) => x,
}));

const mockAudit = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/admin/audit', () => ({
  writeAuditLog: (...args: unknown[]) => mockAudit(...args),
}));
jest.mock('@/lib/webhooks/ssrf', () => ({ assertSafeWebhookUrl: jest.fn() }));

import { NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { DELETE as borrarComentario } from '@/app/api/admin/feed/comments/[id]/route';
import { DELETE as borrarSuscriptor } from '@/app/api/admin/subscribers/[id]/route';
import { DELETE as borrarWebhook } from '@/app/api/admin/webhooks/[id]/route';

const mockFrom = supabaseServer.from as jest.Mock;

function simular(resultado: { data: unknown; error: unknown }) {
  const select = jest.fn().mockResolvedValue(resultado);
  mockFrom.mockReturnValue({ delete: () => ({ eq: () => ({ select }) }) });
  return select;
}

const casos: Array<[string, typeof borrarComentario, string]> = [
  ['feed/comments/[id]', borrarComentario, 'feed_comment.delete'],
  ['subscribers/[id]', borrarSuscriptor, 'subscriber.delete'],
  ['webhooks/[id]', borrarWebhook, 'webhook.delete'],
];

beforeEach(() => {
  mockFrom.mockReset();
  mockAudit.mockClear();
  mockRequireAdmin.mockResolvedValue({
    ok: true,
    actor: { userId: 'u1', email: 'o@test.com', role: 'owner' },
  });
});

describe.each(casos)('DELETE admin/%s', (_ruta, DELETE, accion) => {
  const llamar = () =>
    DELETE(new NextRequest('http://localhost/api/admin/x/abc', { method: 'DELETE' }), {
      params: Promise.resolve({ id: 'abc' }),
    });

  it('fila inexistente: 404 y sin auditoría', async () => {
    simular({ data: [], error: null });
    const res = await llamar();
    expect(res.status).toBe(404);
    expect(mockAudit).not.toHaveBeenCalled();
  });

  it('fila borrada: 200, success y auditoría', async () => {
    const select = simular({ data: [{ id: 'abc' }], error: null });
    const res = await llamar();
    expect(select).toHaveBeenCalledWith('id');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });
    expect(mockAudit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ action: accion, resourceId: 'abc' })
    );
  });
});
