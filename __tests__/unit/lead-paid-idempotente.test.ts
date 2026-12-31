/**
 * `lead.paid` solo se emite en la transición real a `paid`
 * (status route y payment/confirm).
 */
type Res = { data: unknown; error: unknown };
const estado: {
  existing: Res;
  update: Res;
  single: Res;
  calls: Array<[string, unknown[]]>;
} = {
  existing: { data: null, error: null },
  update: { data: [], error: null },
  single: { data: null, error: null },
  calls: [],
};

function builder() {
  const b: Record<string, unknown> = {};
  for (const m of ['select', 'eq', 'neq', 'update']) {
    b[m] = jest.fn((...args: unknown[]) => {
      estado.calls.push([m, args]);
      return b;
    });
  }
  b.maybeSingle = jest.fn(async () => {
    estado.calls.push(['maybeSingle', []]);
    return estado.existing;
  });
  b.single = jest.fn(async () => {
    estado.calls.push(['single', []]);
    return estado.single;
  });
  b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(estado.update).then(resolve);
  return b;
}

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: jest.fn(() => builder()) },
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
jest.mock('@/lib/chatbot/telegram', () => ({ notifyTelegram: jest.fn(async () => ({ sent: true })) }));

import { NextRequest } from 'next/server';
import { PATCH } from '@/app/api/admin/leads/[id]/status/route';
import { POST } from '@/app/api/payment/confirm/route';
import { writeAuditLog } from '@/lib/admin/audit';
import { dispatchEvent } from '@/lib/events/dispatcher';
import { notifyTelegram } from '@/lib/chatbot/telegram';

const emitidos = (nombre: string) =>
  (dispatchEvent as jest.Mock).mock.calls.filter((c) => c[0] === nombre);
const huboUpdate = () => estado.calls.some(([m]) => m === 'update');

function patch(status: string) {
  const req = new NextRequest('http://localhost/api/admin/leads/L1/status', {
    method: 'PATCH',
    body: JSON.stringify({ status }),
  });
  return PATCH(req, { params: Promise.resolve({ id: 'L1' }) });
}

function confirmar() {
  return POST(
    new NextRequest('http://localhost/api/payment/confirm', {
      method: 'POST',
      body: JSON.stringify({ leadId: 'L1', amount: 100, method: 'nequi' }),
    })
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  estado.calls = [];
  estado.existing = { data: null, error: null };
  estado.update = { data: [], error: null };
  estado.single = { data: null, error: null };
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('PATCH /api/admin/leads/[id]/status', () => {
  it('contacted → paid emite lead.paid una vez y usa .neq', async () => {
    estado.existing = { data: { status: 'contacted' }, error: null };
    estado.update = { data: [{ id: 'L1', name: 'A', email: 'a@a.co' }], error: null };
    const res = await patch('paid');
    expect(res.status).toBe(200);
    expect(emitidos('lead.paid')).toHaveLength(1);
    expect(estado.calls).toContainEqual(['neq', ['status', 'paid']]);
    expect(writeAuditLog).toHaveBeenCalledTimes(1);
  });

  it('paid → paid no actualiza, no emite ni audita', async () => {
    estado.existing = { data: { status: 'paid' }, error: null };
    const res = await patch('paid');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true, status: 'paid', unchanged: true });
    expect(huboUpdate()).toBe(false);
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(writeAuditLog).not.toHaveBeenCalled();
  });

  it('update con 0 filas (carrera) → 200 unchanged sin emitir', async () => {
    estado.existing = { data: { status: 'contacted' }, error: null };
    estado.update = { data: [], error: null };
    const res = await patch('paid');
    expect(res.status).toBe(200);
    expect((await res.json()).unchanged).toBe(true);
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(writeAuditLog).not.toHaveBeenCalled();
  });

  it('lead inexistente → 404 y no se llama a update', async () => {
    estado.existing = { data: null, error: null };
    const res = await patch('paid');
    expect(res.status).toBe(404);
    expect(huboUpdate()).toBe(false);
    expect(dispatchEvent).not.toHaveBeenCalled();
    expect(writeAuditLog).not.toHaveBeenCalled();
  });

  it('una excepción no filtra el mensaje crudo', async () => {
    estado.existing = { data: { status: 'new' }, error: null };
    estado.update = { data: [{ id: 'L1' }], error: null };
    (writeAuditLog as jest.Mock).mockRejectedValueOnce(new Error('detalle interno secreto'));
    const res = await patch('contacted');
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'Error interno del servidor' });
  });
});

describe('POST /api/payment/confirm', () => {
  const updates = () =>
    estado.calls.filter(([m]) => m === 'update').map(([, args]) => args[0] as Record<string, unknown>);

  it('lead contacted → la transición es condicional y emite lead.paid', async () => {
    estado.existing = { data: { notes: 'n' }, error: null };
    estado.update = { data: [{ id: 'L1' }], error: null };
    estado.single = { data: { name: 'A', email: 'a@a.co' }, error: null };
    const res = await confirmar();
    expect(res.status).toBe(200);
    expect(estado.calls).toContainEqual(['neq', ['status', 'paid']]);
    expect(emitidos('lead.paid')).toHaveLength(1);
  });

  it('el update que pone paid y paid_at no lleva la nota (se escribe aparte)', async () => {
    estado.existing = { data: { notes: 'n' }, error: null };
    estado.update = { data: [{ id: 'L1' }], error: null };
    estado.single = { data: { name: 'A', email: 'a@a.co' }, error: null };
    await confirmar();
    const transicion = updates().find((u) => u.status === 'paid');
    expect(transicion).toBeDefined();
    expect(transicion).toHaveProperty('paid_at');
    expect(transicion).not.toHaveProperty('notes');
    expect(updates().some((u) => typeof u.notes === 'string' && !('status' in u))).toBe(true);
  });

  it('lead ya paid (la transición no devuelve fila) → nota, aviso y auditoría, sin lead.paid', async () => {
    estado.existing = { data: { notes: 'n' }, error: null };
    estado.update = { data: [], error: null };
    estado.single = { data: { name: 'A', email: 'a@a.co' }, error: null };
    const res = await confirmar();
    expect(res.status).toBe(200);
    expect(huboUpdate()).toBe(true);
    expect(notifyTelegram).toHaveBeenCalledTimes(1);
    expect(writeAuditLog).toHaveBeenCalledTimes(1);
    expect(emitidos('lead.paid')).toHaveLength(0);
  });

  it('carrera: dos confirmaciones leen contacted y solo la que gana la transición emite', async () => {
    estado.existing = { data: { notes: 'n' }, error: null };
    estado.single = { data: { name: 'A', email: 'a@a.co' }, error: null };
    estado.update = { data: [{ id: 'L1' }], error: null };
    await confirmar();
    estado.update = { data: [], error: null };
    await confirmar();
    expect(emitidos('lead.paid')).toHaveLength(1);
  });

  it('lead inexistente → 404 sin update', async () => {
    estado.existing = { data: null, error: null };
    const res = await confirmar();
    expect(res.status).toBe(404);
    expect(huboUpdate()).toBe(false);
  });
});
