/**
 * `POST /api/admin/invoices/generate`: el esquema rechaza fechas inexistentes,
 * listas desmesuradas, cantidades decimales, precios infinitos y descripciones
 * enormes, acepta lo que envía el formulario y redondea las sumas a 2 decimales.
 */
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: jest.fn(), storage: { from: jest.fn() } },
}));

const mockRequireAdmin = jest.fn();
jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: (...args: unknown[]) => mockRequireAdmin(...args),
}));
jest.mock('@/lib/admin/audit', () => ({ writeAuditLog: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/lib/events/dispatcher', () => ({ dispatchEvent: jest.fn().mockResolvedValue(undefined) }));
jest.mock('@/lib/invoices/generate', () => ({
  generateInvoicePDF: jest.fn().mockResolvedValue(new Uint8Array([1])),
}));

import { NextRequest } from 'next/server';
import { supabaseServer } from '@/lib/supabaseServer';
import { POST } from '@/app/api/admin/invoices/generate/route';

const mockFrom = supabaseServer.from as jest.Mock;
const mockStorage = (supabaseServer.storage as unknown as { from: jest.Mock }).from;
const LEAD = '3f2b8c1e-5a4d-4e6f-9a7b-1c2d3e4f5a6b';

let insertado: Record<string, unknown> | null;

function montarBase() {
  insertado = null;
  mockFrom.mockImplementation((tabla: string) => {
    if (tabla === 'leads') {
      return {
        select: () => ({
          eq: () => ({
            single: () =>
              Promise.resolve({ data: { id: LEAD, name: 'Ana', email: 'a@b.co' }, error: null }),
          }),
        }),
        // El update de estado encadena .eq('id').eq('status','new'): cada eq
        // admite otro y la cadena se puede esperar.
        update: () => {
          const cadena = {
            eq: () => cadena,
            then: (ok: (v: { error: null }) => unknown) => Promise.resolve({ error: null }).then(ok),
          };
          return cadena;
        },
      };
    }
    return {
      select: () => ({ like: () => Promise.resolve({ data: [], error: null }) }),
      insert: (fila: Record<string, unknown>) => {
        insertado = fila;
        return {
          select: () => ({
            single: () => Promise.resolve({ data: { id: 'inv1', number: 'INV-1' }, error: null }),
          }),
        };
      },
      update: () => ({ eq: () => Promise.resolve({ error: null }) }),
      delete: () => ({ eq: () => Promise.resolve({ error: null }) }),
    };
  });
  mockStorage.mockReturnValue({
    upload: () => Promise.resolve({ data: { path: 'f.pdf' }, error: null }),
  });
}

function peticion(cuerpo: string | Record<string, unknown>) {
  return new NextRequest('http://localhost/api/admin/invoices/generate', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
}

const tipico = () => ({
  lead_id: LEAD,
  due_date: '2026-03-15',
  currency: 'USD',
  notes: '',
  items: [{ description: 'Diseño web', quantity: 1, price: 0 }],
});

let errorSpy: jest.SpyInstance;
beforeEach(() => {
  mockFrom.mockReset();
  montarBase();
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  mockRequireAdmin.mockResolvedValue({
    ok: true,
    actor: { userId: 'u1', email: 'o@test.com', role: 'owner' },
  });
});
afterEach(() => errorSpy.mockRestore());

describe('POST /api/admin/invoices/generate — esquema', () => {
  it('el cuerpo típico del formulario pasa', async () => {
    const res = await POST(peticion(tipico()));
    expect(res.status).toBe(200);
  });

  it('fecha con formato válido pero inexistente (2026-02-30): 400', async () => {
    const res = await POST(peticion({ ...tipico(), due_date: '2026-02-30' }));
    expect(res.status).toBe(400);
    expect(insertado).toBeNull();
  });

  it('fecha con otro formato: 400', async () => {
    const res = await POST(peticion({ ...tipico(), due_date: '15/03/2026' }));
    expect(res.status).toBe(400);
  });

  it('51 ítems: 400', async () => {
    const items = Array.from({ length: 51 }, () => ({ description: 'x', quantity: 1, price: 1 }));
    const res = await POST(peticion({ ...tipico(), items }));
    expect(res.status).toBe(400);
  });

  it('cantidad decimal: 400', async () => {
    const res = await POST(
      peticion({ ...tipico(), items: [{ description: 'x', quantity: 1.5, price: 1 }] })
    );
    expect(res.status).toBe(400);
  });

  it('precio Infinity (1e309 en el JSON): 400', async () => {
    const crudo = JSON.stringify(tipico()).replace('"price":0', '"price":1e309');
    const res = await POST(peticion(crudo));
    expect(res.status).toBe(400);
    expect(insertado).toBeNull();
  });

  it('descripción de 201 caracteres: 400', async () => {
    const res = await POST(
      peticion({ ...tipico(), items: [{ description: 'x'.repeat(201), quantity: 1, price: 1 }] })
    );
    expect(res.status).toBe(400);
  });

  it('moneda con formato inválido: 400; en minúsculas se pasa a mayúsculas', async () => {
    expect((await POST(peticion({ ...tipico(), currency: 'US1' }))).status).toBe(400);
    expect((await POST(peticion({ ...tipico(), currency: 'usd' }))).status).toBe(200);
    expect(insertado?.currency).toBe('USD');
  });

  it('notas de más de 2000 caracteres: 400', async () => {
    const res = await POST(peticion({ ...tipico(), notes: 'n'.repeat(2001) }));
    expect(res.status).toBe(400);
  });

  it('0.1 + 0.2 en precios suma 0.3 exacto en lo que se inserta', async () => {
    const res = await POST(
      peticion({
        ...tipico(),
        items: [
          { description: 'a', quantity: 1, price: 0.1 },
          { description: 'b', quantity: 1, price: 0.2 },
        ],
      })
    );
    expect(res.status).toBe(200);
    expect(insertado?.subtotal).toBe(0.3);
    expect(insertado?.total).toBe(0.3);
  });
});
