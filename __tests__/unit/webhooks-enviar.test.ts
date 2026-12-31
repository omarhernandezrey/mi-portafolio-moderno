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

import { enviarWebhook, mensajeErrorEnvio } from '@/lib/webhooks/enviar';
import { DestinoBloqueadoError } from '@/lib/webhooks/ssrf';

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
    expect(opts.agent).toBe(false);
    expect(opts.headers['Accept-Encoding']).toBe('identity');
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
    await expect(enviarWebhook('http://hooks.example', OPCIONES)).rejects.toBeInstanceOf(DestinoBloqueadoError);
    expect(mockRequest).not.toHaveBeenCalled();
  });
});

describe('enviarWebhook: detalles', () => {
  it('servername va sin el punto final del host', async () => {
    responderCon(new FakeRes(), 200, (r) => r.emit('end'));
    await enviarWebhook('https://example.com./x', OPCIONES);
    expect(mockRequest.mock.calls[0][0].servername).toBe('example.com');
  });
  it('con IP pública literal no se fija servername', async () => {
    responderCon(new FakeRes(), 200, (r) => r.emit('end'));
    await enviarWebhook('https://8.8.8.8/x', OPCIONES);
    expect(mockRequest.mock.calls[0][0].servername).toBeUndefined();
  });
});

describe('enviarWebhook: robustez', () => {
  it('el recorte no deja un sustituto alto suelto', async () => {
    responderCon(new FakeRes(), 200, (r) => r.emit('data', 'a'.repeat(999) + '😀'));
    const out = await enviarWebhook('https://hooks.example', OPCIONES);
    expect(out.body).toBe('a'.repeat(999));
    expect(out.body).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it('si request lanza de forma síncrona, rechaza mapeado y limpia el temporizador', async () => {
    jest.useFakeTimers();
    try {
      mockRequest.mockImplementation(() => { throw new TypeError('Invalid character in header content 10.0.0.1'); });
      await expect(enviarWebhook('https://hooks.example', OPCIONES)).rejects.toThrow('Error de red al enviar el webhook');
      expect(jest.getTimerCount()).toBe(0);
    } finally { jest.useRealTimers(); }
  });
});

describe('mensajeErrorEnvio', () => {
  const con = (code: string, message = 'detalle 10.1.2.3:443') => Object.assign(new Error(message), { code });
  it.each([
    ['ECONNREFUSED', 'Conexión rechazada por el destino'],
    ['ETIMEDOUT', 'Tiempo de espera agotado'],
    ['ENOTFOUND', 'No se pudo resolver el dominio'],
    ['EAI_AGAIN', 'No se pudo resolver el dominio'],
    ['CERT_HAS_EXPIRED', 'Certificado TLS no válido'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'Certificado TLS no válido'],
    ['DEPTH_ZERO_SELF_SIGNED_CERT', 'Certificado TLS no válido'],
    ['UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'Certificado TLS no válido'],
    ['SELF_SIGNED_CERT_IN_CHAIN', 'Certificado TLS no válido'],
    ['ECONNRESET', 'Error de red al enviar el webhook'],
  ])('%s -> %s', (code, texto) => {
    expect(mensajeErrorEnvio(con(code))).toBe(texto);
  });
  it('un mensaje de Node con IP o SAN no sobrevive', () => {
    const e = con('ECONNREFUSED', 'connect ECONNREFUSED 10.0.0.5:443');
    expect(mensajeErrorEnvio(e)).not.toMatch(/\d+\.\d+\.\d+\.\d+/);
    expect(mensajeErrorEnvio(new Error('Host: a.com. is not in the cert\'s altnames: DNS:b.com'))).toBe('Error de red al enviar el webhook');
    expect(mensajeErrorEnvio('cualquier cosa')).toBe('Error de red al enviar el webhook');
  });
  it('DestinoBloqueadoError conserva su propio mensaje', () => {
    expect(mensajeErrorEnvio(new DestinoBloqueadoError('Destino restringido'))).toBe('Destino restringido');
  });
  it('el timeout propio se traduce', async () => {
    jest.useFakeTimers();
    try {
      mockRequest.mockReturnValue(new FakeReq());
      const p = enviarWebhook('https://hooks.example', { ...OPCIONES, timeoutMs: 100 }).catch((e) => e);
      await jest.advanceTimersByTimeAsync(200);
      expect(mensajeErrorEnvio(await p)).toBe('Tiempo de espera agotado');
    } finally { jest.useRealTimers(); }
  });
});
