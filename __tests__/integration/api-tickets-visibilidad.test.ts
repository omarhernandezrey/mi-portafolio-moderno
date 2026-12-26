/**
 * Un ticket puede traer su lead embebido. Si el lead es del robot, un `viewer`
 * recibe `lead: null`: el ticket se sigue viendo, el cliente no.
 */
const mockFrom = jest.fn();
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: (...a: unknown[]) => mockFrom(...a) },
}));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...a: unknown[]) => mockRequireAdmin(...a),
}));

jest.mock('@/lib/chatbot/telegram', () => ({ notifyTelegram: jest.fn() }));
jest.mock('@/lib/admin/audit', () => ({ writeAuditLog: jest.fn() }));
jest.mock('@/lib/events/dispatcher', () => ({ dispatchEvent: jest.fn() }));

import { NextRequest } from 'next/server';
import { GET as listarTickets } from '@/app/api/tickets/route';
import { GET as detalleTicket } from '@/app/api/tickets/[id]/route';

function comoRol(role: string | null) {
  mockRequireAdmin.mockResolvedValue({
    ok: true, user: { id: 'u1' }, role, email: 'o@test.com', actor: { userId: 'u1' },
  });
}

function ticketCon(source: string | null | undefined) {
  const lead = source === undefined ? null : { name: 'Cliente', company: 'Empresa', source };
  return { id: 't1', title: 'Soporte', status: 'open', lead_id: 'l1', lead };
}

function tablaDevuelve(data: unknown) {
  const self: Record<string, unknown> = {};
  for (const m of ['select', 'order', 'eq']) self[m] = jest.fn(() => self);
  self.single = jest.fn(async () => ({ data, error: null }));
  self.then = (resolve: (v: unknown) => unknown) => Promise.resolve({ data, error: null }).then(resolve);
  mockFrom.mockReturnValue(self);
  return self;
}

const paramsDetalle = { params: Promise.resolve({ id: 't1' }) };
const reqDetalle = new NextRequest('http://localhost/api/tickets/t1');

beforeEach(() => jest.clearAllMocks());

describe('GET /api/tickets — lead embebido', () => {
  it('pide `source` del lead para poder decidir', async () => {
    comoRol('viewer');
    const self = tablaDevuelve([]);
    await listarTickets();
    expect(String((self.select as jest.Mock).mock.calls[0][0])).toContain('source');
  });

  it('viewer + lead del robot: lead null y el ticket sigue', async () => {
    comoRol('viewer');
    tablaDevuelve([ticketCon('sales_bot')]);
    const cuerpo = await (await listarTickets()).json();
    expect(cuerpo[0].lead).toBeNull();
    expect(cuerpo[0].title).toBe('Soporte');
    expect(cuerpo[0].lead_id).toBe('l1');
  });

  it('viewer + lead de otra fuente: lead presente', async () => {
    comoRol('viewer');
    tablaDevuelve([ticketCon('contact_form')]);
    const cuerpo = await (await listarTickets()).json();
    expect(cuerpo[0].lead.name).toBe('Cliente');
  });

  it('assistant + lead del robot: lead presente', async () => {
    comoRol('assistant');
    tablaDevuelve([ticketCon('sales_bot')]);
    const cuerpo = await (await listarTickets()).json();
    expect(cuerpo[0].lead.name).toBe('Cliente');
  });

  it('rol nulo + lead del robot: falla cerrado', async () => {
    comoRol(null);
    tablaDevuelve([ticketCon('sales_bot')]);
    const cuerpo = await (await listarTickets()).json();
    expect(cuerpo[0].lead).toBeNull();
  });

  it('ticket sin lead: sigue sin lead', async () => {
    comoRol('viewer');
    tablaDevuelve([ticketCon(undefined)]);
    const cuerpo = await (await listarTickets()).json();
    expect(cuerpo[0].lead).toBeNull();
  });
});

describe('GET /api/tickets/[id] — lead embebido', () => {
  it('viewer + lead del robot: lead null y el ticket sigue', async () => {
    comoRol('viewer');
    tablaDevuelve(ticketCon('sales_bot'));
    const res = await detalleTicket(reqDetalle, paramsDetalle);
    const cuerpo = await res.json();
    expect(res.status).toBe(200);
    expect(cuerpo.lead).toBeNull();
    expect(cuerpo.title).toBe('Soporte');
  });

  it('viewer + lead de otra fuente: lead presente', async () => {
    comoRol('viewer');
    tablaDevuelve(ticketCon('manual'));
    const cuerpo = await (await detalleTicket(reqDetalle, paramsDetalle)).json();
    expect(cuerpo.lead.name).toBe('Cliente');
  });

  it('assistant + lead del robot: lead presente', async () => {
    comoRol('assistant');
    tablaDevuelve(ticketCon('sales_bot'));
    const cuerpo = await (await detalleTicket(reqDetalle, paramsDetalle)).json();
    expect(cuerpo.lead.name).toBe('Cliente');
  });

  it('rol nulo + lead del robot: falla cerrado', async () => {
    comoRol(null);
    tablaDevuelve(ticketCon('sales_bot'));
    const cuerpo = await (await detalleTicket(reqDetalle, paramsDetalle)).json();
    expect(cuerpo.lead).toBeNull();
  });
});
