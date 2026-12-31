/**
 * SSRF por redirección en los webhooks salientes.
 *
 * Defecto real encontrado en la auditoría de backend. `assertSafeWebhookUrl`
 * resuelve el DNS y valida la IP del destino ANTES de salir, y lo hace bien
 * (loopback, 10/8, 172.16/12, 192.168/16, 169.254, IPv6…). Pero el valor por
 * omisión de `fetch` es `redirect: 'follow'`: un destino que pasa el guard
 * porque su IP es pública podía responder
 * `302 Location: http://169.254.169.254/latest/meta-data/...` y `fetch`
 * saltaba a la metadata de la nube desde dentro de la función, con el guard
 * ya superado. En la ruta de prueba, además, el cuerpo de ESA respuesta se
 * guardaba en `webhook_logs.response_body` y quedaba legible desde el panel.
 *
 * Los dos emisores envían ahora con `enviarWebhook` (https.request con la IP
 * validada, sin seguir redirecciones). Estos tests fijan que ambos pasan por
 * él, que `fetch` global no se usa y que un 3xx se registra como respuesta.
 */
const mockFrom = jest.fn();
jest.mock('@/lib/supabaseServer', () => ({
  supabaseServer: { from: (...args: unknown[]) => mockFrom(...args) },
}));

const mockAssertSafe = jest.fn();
jest.mock('@/lib/webhooks/ssrf', () => ({
  ...jest.requireActual('@/lib/webhooks/ssrf'),
  assertSafeWebhookUrl: (...args: unknown[]) => mockAssertSafe(...args),
}));

const mockEnviar = jest.fn();
jest.mock('@/lib/webhooks/enviar', () => ({
  ...jest.requireActual('@/lib/webhooks/enviar'),
  enviarWebhook: (...args: unknown[]) => mockEnviar(...args),
}));

jest.mock('@/lib/admin/auth', () => ({
  requireAdmin: jest.fn(async () => ({ ok: true, actor: { id: 'a1' } })),
}));
jest.mock('@/lib/admin/audit', () => ({ writeAuditLog: jest.fn(async () => undefined) }));

import { dispatchEvent } from '@/lib/events/dispatcher';
import { DestinoBloqueadoError } from '@/lib/webhooks/ssrf';
import { POST as probarWebhook } from '@/app/api/admin/webhooks/[id]/test/route';
import type { NextRequest } from 'next/server';

const WEBHOOK = {
  id: 'w1',
  url: 'https://destino-que-parece-legitimo.example',
  secret: 's3cr3t',
  active: true,
  events: ['lead.created'],
};

/** `.from('webhooks')` devuelve el webhook; `.from('webhook_logs')` traga el insert. */
function supabaseConUnWebhook() {
  mockFrom.mockImplementation((tabla: string) => {
    if (tabla === 'webhooks') {
      return {
        select: () => ({
          eq: () => ({
            contains: async () => ({ data: [WEBHOOK], error: null }),
          }),
        }),
      };
    }
    return { insert: async () => ({ error: null }) };
  });
}

let fetchSpy: jest.SpyInstance;
let errorSpy: jest.SpyInstance;
let inserts: Record<string, unknown>[];

beforeEach(() => {
  jest.clearAllMocks();
  inserts = [];
  mockFrom.mockImplementation((tabla: string) => {
    if (tabla === 'webhooks') {
      return {
        select: () => ({
          eq: (col: string) =>
            col === 'id'
              ? { single: async () => ({ data: WEBHOOK, error: null }) }
              : { contains: async () => ({ data: [WEBHOOK], error: null }) },
        }),
      };
    }
    return { insert: async (fila: Record<string, unknown>) => { inserts.push(fila); return { error: null }; } };
  });
  mockAssertSafe.mockResolvedValue({ ok: true });
  mockEnviar.mockResolvedValue({ status: 200, body: 'ok' });
  errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue(new Response('ok', { status: 200 }));
});

afterEach(() => {
  fetchSpy.mockRestore();
  errorSpy.mockRestore();
});

describe('dispatcher de webhooks', () => {
  it('envía con enviarWebhook y no usa fetch (no se siguen redirecciones)', async () => {
    await dispatchEvent('lead.created', { id: 'lead1' });
    expect(mockEnviar).toHaveBeenCalledTimes(1);
    expect(mockEnviar.mock.calls[0][0]).toBe(WEBHOOK.url);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('un 302 se registra como respuesta y no se reintenta', async () => {
    mockEnviar.mockResolvedValue({ status: 302, body: '' });
    await dispatchEvent('lead.created', { id: 'lead1' });
    expect(mockEnviar).toHaveBeenCalledTimes(1);
    expect(inserts[0]).toMatchObject({ webhook_id: 'w1', response_status: 302, attempt: 1 });
  });

  it('sigue validando el destino antes de salir', async () => {
    await dispatchEvent('lead.created', { id: 'lead1' });
    expect(mockAssertSafe).toHaveBeenCalledWith(WEBHOOK.url);
  });

  it('si el destino está bloqueado, no hay petición', async () => {
    mockAssertSafe.mockResolvedValue({ ok: false, error: 'IP privada' });
    await dispatchEvent('lead.created', { id: 'lead1' });
    expect(mockEnviar).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('mantiene timeout y firma al enviar', async () => {
    await dispatchEvent('lead.created', { id: 'lead1' });
    const opc = mockEnviar.mock.calls[0][1];
    expect(opc.timeoutMs).toBe(10000);
    expect(opc.headers['X-Webhook-Signature']).toMatch(/^sha256=[0-9a-f]{64}$/);
  });
});

describe('dispatcher: reintentos y mensajes', () => {
  async function despachar() {
    jest.useFakeTimers();
    try {
      const p = dispatchEvent('lead.created', { id: 'lead1' });
      await jest.advanceTimersByTimeAsync(20000);
      await p;
    } finally {
      jest.useRealTimers();
    }
  }

  it('un destino bloqueado se registra y no se reintenta', async () => {
    mockEnviar.mockRejectedValue(new DestinoBloqueadoError('Destino restringido'));
    await despachar();
    expect(mockEnviar).toHaveBeenCalledTimes(1);
    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ error: 'Destino restringido', attempt: 1 });
  });

  it('el log de consola lleva el id y el code, no la URL', async () => {
    mockEnviar.mockRejectedValue(Object.assign(new Error('x'), { code: 'ECONNREFUSED' }));
    await despachar();
    const texto = errorSpy.mock.calls.map((c) => c.map(String).join(' ')).join('\n');
    expect(texto).toContain('w1');
    expect(texto).toContain('ECONNREFUSED');
    expect(texto).not.toContain(WEBHOOK.url);
  });

  it('un error de red se reintenta hasta 3 intentos y se guarda mapeado, sin IP', async () => {
    mockEnviar.mockRejectedValue(Object.assign(new Error('connect ECONNREFUSED 10.0.0.5:443'), { code: 'ECONNREFUSED' }));
    await despachar();
    expect(mockEnviar).toHaveBeenCalledTimes(3);
    expect(inserts).toHaveLength(3);
    expect(inserts[0].error).toBe('Conexión rechazada por el destino');
  });
});

describe('ruta de prueba de webhooks', () => {
  const llamar = () =>
    probarWebhook({} as NextRequest, { params: Promise.resolve({ id: 'w1' }) });

  it('usa enviarWebhook, no fetch, y registra un 302 como respuesta', async () => {
    mockEnviar.mockResolvedValue({ status: 302, body: '' });
    const res = await llamar();
    expect(mockEnviar).toHaveBeenCalledTimes(1);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(inserts[0]).toMatchObject({ response_status: 302, event_type: 'ping' });
    expect((await res.json()).status).toBe(302);
  });

  it('si enviarWebhook falla, el error queda en el log', async () => {
    mockEnviar.mockRejectedValue(Object.assign(new Error('connect ETIMEDOUT 10.0.0.5:443'), { code: 'ETIMEDOUT' }));
    const res = await llamar();
    expect(inserts[0]).toMatchObject({ error: 'Tiempo de espera agotado' });
    const json = await res.json();
    expect(json.success).toBe(false);
    expect(json.error).toBe('Tiempo de espera agotado');
  });
});
