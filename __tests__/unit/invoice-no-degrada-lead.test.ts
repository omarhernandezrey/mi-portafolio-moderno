/**
 * Generar una factura solo avanza el lead desde `new`; nunca degrada
 * un lead followed_up/paid a `contacted`.
 */
const LEAD_ID = '11111111-1111-4111-8111-111111111111';
const leadUpdates: Array<{ values: unknown; filtros: Array<[string, unknown]> }> = [];

function builder(tabla: string) {
  const filtros: Array<[string, unknown]> = [];
  let values: unknown = null;
  let esUpdate = false;
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'like', 'insert', 'delete']) b[m] = jest.fn(() => b);
  b.update = jest.fn((v: unknown) => {
    esUpdate = true;
    values = v;
    return b;
  });
  b.eq = jest.fn((col: string, val: unknown) => {
    filtros.push([col, val]);
    return b;
  });
  b.single = jest.fn(async () => {
    if (tabla === 'leads') return { data: { id: LEAD_ID, name: 'A', email: 'a@a.co' }, error: null };
    return { data: { id: 'inv-1', number: 'INV-2026-001' }, error: null };
  });
  b.then = (resolve: (v: unknown) => unknown) => {
    if (tabla === 'leads' && esUpdate) leadUpdates.push({ values, filtros: [...filtros] });
    return Promise.resolve({ data: [], error: null }).then(resolve);
  };
  return b;
}

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: {
    from: jest.fn((t: string) => builder(t)),
    storage: {
      from: jest.fn(() => ({
        upload: jest.fn(async () => ({ data: { path: 'f.pdf' }, error: null })),
      })),
    },
  },
}));
jest.mock('@/lib/invoices/generate', () => ({
  generateInvoicePDF: jest.fn(async () => new Uint8Array([1])),
}));
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: jest.fn(async () => ({
    ok: true,
    user: { id: 'u1' },
    role: 'owner',
    email: 'x@test.local',
    actor: { userId: 'u1', email: 'x@test.local', role: 'owner' },
  })),
}));
jest.mock('@/lib/admin/audit', () => ({ writeAuditLog: jest.fn(async () => undefined) }));
jest.mock('@/lib/events/dispatcher', () => ({ dispatchEvent: jest.fn(async () => undefined) }));

import { NextRequest } from 'next/server';
import { POST } from '@/app/api/admin/invoices/generate/route';

describe('POST /api/admin/invoices/generate', () => {
  it('el update del lead a contacted solo aplica si sigue en new', async () => {
    const res = await POST(
      new NextRequest('http://localhost/api/admin/invoices/generate', {
        method: 'POST',
        body: JSON.stringify({
          lead_id: LEAD_ID,
          due_date: '2026-12-31',
          items: [{ description: 'Servicio', quantity: 1, price: 100 }],
        }),
      })
    );
    expect(res.status).toBe(200);
    expect(leadUpdates).toHaveLength(1);
    expect(leadUpdates[0].values).toEqual({ status: 'contacted' });
    expect(leadUpdates[0].filtros).toContainEqual(['status', 'new']);
    expect(leadUpdates[0].filtros).toContainEqual(['id', LEAD_ID]);
  });
});
