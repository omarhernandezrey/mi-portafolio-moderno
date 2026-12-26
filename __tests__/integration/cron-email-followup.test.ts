/**
 * Tests de `GET /api/cron/email-followup`: el seguimiento automático escribe al VISITANTE, así que no
 * debe alcanzar a los leads del robot de ventas (`sales_bot`), pero sí a las filas viejas sin fuente.
 * Supabase y el envío se simulan; el filtro `.or()` se interpreta de verdad para comprobar la semántica.
 */
jest.mock('@/config/env', () => ({
  serverEnv: { CRON_SECRET: 'test-cron-secret-largo' },
}));

type Fila = Record<string, unknown>;
const tablas: Record<string, Fila[]> = {};

/** Constructor mínimo de consultas: eq, is, not, lt, limit, update y `.or('col.is.null,col.neq.valor')`. */
class Consulta implements PromiseLike<{ data: Fila[] | null; error: null }> {
  private filtros: Array<(f: Fila) => boolean> = [];
  private cambios: Fila | null = null;
  private tope = Infinity;
  constructor(private readonly tabla: string) {}
  select() {
    return this;
  }
  update(c: Fila) {
    this.cambios = c;
    return this;
  }
  eq(col: string, v: unknown) {
    this.filtros.push((f) => f[col] === v);
    return this;
  }
  is(col: string, v: null) {
    this.filtros.push((f) => (f[col] ?? null) === v);
    return this;
  }
  not(col: string, _op: string, v: null) {
    this.filtros.push((f) => (f[col] ?? null) !== v);
    return this;
  }
  lt(col: string, v: string) {
    this.filtros.push((f) => String(f[col]) < v);
    return this;
  }
  or(expresion: string) {
    const alternativas = expresion.split(',').map((parte) => {
      const [col, op, ...resto] = parte.split('.');
      const valor = resto.join('.');
      if (op === 'is' && valor === 'null') return (f: Fila) => (f[col] ?? null) === null;
      if (op === 'neq') return (f: Fila) => f[col] !== valor;
      throw new Error(`filtro .or() no soportado en la prueba: ${parte}`);
    });
    this.filtros.push((f) => alternativas.some((a) => a(f)));
    return this;
  }
  limit(n: number) {
    this.tope = n;
    return this;
  }
  then<A, B>(
    ok?: ((v: { data: Fila[] | null; error: null }) => A | PromiseLike<A>) | null,
    ko?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    const filas = (tablas[this.tabla] ?? []).filter((f) => this.filtros.every((p) => p(f))).slice(0, this.tope);
    if (this.cambios) {
      for (const f of filas) Object.assign(f, this.cambios);
      return Promise.resolve({ data: null, error: null }).then(ok, ko);
    }
    return Promise.resolve({ data: filas, error: null }).then(ok, ko);
  }
}

jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: (tabla: string) => new Consulta(tabla) },
}));

const mockSeguimiento = jest.fn();
jest.mock('@/lib/chatbot/email', () => ({
  sendFollowUpEmail: (...args: unknown[]) => mockSeguimiento(...args),
  sendLeadMagnetFollowUp: jest.fn().mockResolvedValue(true),
}));
jest.mock('@/lib/chatbot/telegram', () => ({
  notifyTelegram: jest.fn().mockResolvedValue({ sent: true }),
}));

import { NextRequest } from 'next/server';
import { GET } from '@/app/api/cron/email-followup/route';

function peticion() {
  return new NextRequest('http://localhost/api/cron/email-followup', {
    headers: { authorization: 'Bearer test-cron-secret-largo' },
  });
}

const lead = (id: string, source: string | null, parcial: Fila = {}): Fila => ({
  id,
  name: `Lead ${id}`,
  email: `${id}@example.com`,
  service_requested: 'Web',
  status: 'cold',
  source,
  ...parcial,
});

beforeEach(() => {
  for (const k of Object.keys(tablas)) delete tablas[k];
  tablas.leads = [];
  tablas.subscribers = [];
  mockSeguimiento.mockReset();
  mockSeguimiento.mockResolvedValue(true);
});

describe('GET /api/cron/email-followup — leads', () => {
  it('lead frío del formulario de contacto: se envía y pasa a followed_up', async () => {
    tablas.leads = [lead('a', 'contact_form')];
    const res = await GET(peticion());
    expect(res.status).toBe(200);
    expect(mockSeguimiento).toHaveBeenCalledTimes(1);
    expect(mockSeguimiento.mock.calls[0][0]).toBe('a@example.com');
    expect(tablas.leads[0].status).toBe('followed_up');
  });

  it('lead frío del robot de ventas: no se envía y sigue frío', async () => {
    tablas.leads = [lead('b', 'sales_bot')];
    await GET(peticion());
    expect(mockSeguimiento).not.toHaveBeenCalled();
    expect(tablas.leads[0].status).toBe('cold');
  });

  it('lead frío con fuente nula (filas viejas): se envía', async () => {
    tablas.leads = [lead('c', null)];
    await GET(peticion());
    expect(mockSeguimiento).toHaveBeenCalledTimes(1);
    expect(tablas.leads[0].status).toBe('followed_up');
  });

  it('con los tres a la vez solo salen los dos que no son del robot', async () => {
    tablas.leads = [lead('a', 'contact_form'), lead('b', 'sales_bot'), lead('c', null)];
    const cuerpo = await (await GET(peticion())).json();
    expect(cuerpo.sent).toBe(2);
    expect(tablas.leads.map((l) => l.status)).toEqual(['followed_up', 'cold', 'followed_up']);
  });
});
