/**
 * `enviarWebhook`: conecta con https.request, con el lookup seguro, sin seguir
 * redirecciones y con límites de tiempo y de tamaño de respuesta.
 */
import { EventEmitter } from 'node:events';

const mockRequest = jest.fn();
jest.mock('node:https', () => ({
  __esModule: true,
  request: (...a: unknown[]) => mockRequest(...a),
  default: { request: (...a: unknown[]) => mockRequest(...a) },
}));

const mockAssertSafe = jest.fn();
jest.mock('@/lib/webhooks/ssrf', () => ({
  ...jest.requireActual('@/lib/webhooks/ssrf'),
  assertSafeWebhookUrl: (...a: unknown[]) => mockAssertSafe(...a),
}));

import { enviarWebhook } from '@/lib/webhooks/enviar';

class FakeRes extends EventEmitter {
  statusCode?: number;
  headers: Record<string, string> = {};
  setEncoding = jest.fn();
  destroy = jest.fn();
}
class FakeReq extends EventEmitter {
  write = jest.fn();
  end = jest.fn();
  destroy = jest.fn();
  setTimeout = jest.fn();
}

/** Prepara `request` para responder con `res` tras llamar a end(). */
function responderCon(res: FakeRes, status: number, emitir: (res: FakeRes) => void, headers: Record<string, string> = {}) {
  res.statusCode = status;
  res.headers = headers;
  const req = new FakeReq();
  mockRequest.mockImplementation((_opts: unknown, cb: (r: FakeRes) => void) => {
    req.end.mockImplementation(() => {
      cb(res);
      emitir(res);
    });
    return req;
  });
  return req;
}

const OPCIONES = { headers: { 'Content-Type': 'application/json' }, body: '{"a":1}' };

beforeEach(() => {
  jest.clearAllMocks();
  mockAssertSafe.mockResolvedValue({ ok: true });
});

describe('enviarWebhook', () => {
  it('conecta al 443 con un lookup propio y TLS por defecto', async () => {
    responderCon(new FakeRes(), 200, (r) => { r.emit('data', 'ok'); r.emit('end'); });
    const out = await enviarWebhook('https://hooks.example/ruta?x=1', OPCIONES);
    expect(out).toEqual({ status: 200, body: 'ok' });
    const opts = mockRequest.mock.calls[0][0];
    expect(typeof opts.lookup).toBe('function');
    expect(opts.port).toBe(443);
    expect(opts.method).toBe('POST');
    expect(opts.hostname).toBe('hooks.example');
    expect(opts.path).toBe('/ruta?x=1');
    expect(opts.servername).toBe('hooks.example');
    expect(opts.rejectUnauthorized).toBeUndefined();
    expect(opts.headers['Content-Length']).toBe(String(Buffer.byteLength(OPCIONES.body)));
  });

  it('no sigue redirecciones: un 302 se devuelve tal cual y hay una sola petición', async () => {
    responderCon(new FakeRes(), 302, (r) => r.emit('end'), { location: 'http://169.254.169.254/' });
    const out = await enviarWebhook('https://hooks.example', OPCIONES);
    expect(out.status).toBe(302);
    expect(mockRequest).toHaveBeenCalledTimes(1);
  });

  it('recorta el cuerpo a 1000 caracteres y destruye la respuesta', async () => {
    const res = new FakeRes();
    responderCon(res, 200, (r) => { r.emit('data', 'x'.repeat(600)); r.emit('data', 'y'.repeat(600)); });
    const out = await enviarWebhook('https://hooks.example', OPCIONES);
    expect(out.body).toHaveLength(1000);
    expect(res.destroy).toHaveBeenCalled();
  });

  it('rechaza por timeout y destruye la petición', async () => {
    jest.useFakeTimers();
    try {
      const req = new FakeReq();
      mockRequest.mockReturnValue(req);
      const p = enviarWebhook('https://hooks.example', { ...OPCIONES, timeoutMs: 500 });
      const asercion = expect(p).rejects.toThrow(/tiempo|timeout/i);
      await jest.advanceTimersByTimeAsync(600);
      await asercion;
      expect(req.destroy).toHaveBeenCalled();
    } finally {
      jest.useRealTimers();
    }
  });

  it('rechaza http:// sin llamar a request', async () => {
    mockAssertSafe.mockImplementation(jest.requireActual('@/lib/webhooks/ssrf').assertSafeWebhookUrl);
    await expect(enviarWebhook('http://hooks.example', OPCIONES)).rejects.toThrow(/https/);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
