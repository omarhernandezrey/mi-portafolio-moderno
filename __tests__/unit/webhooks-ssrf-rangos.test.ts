/**
 * Rangos bloqueados, esquema/puerto/credenciales y lookup seguro de webhooks.
 */
const mockDnsLookup = jest.fn();
jest.mock('node:dns/promises', () => ({
  __esModule: true,
  default: { lookup: (...a: unknown[]) => mockDnsLookup(...a) },
}));

import {
  isBlockedIp, assertSafeWebhookUrl, crearLookupSeguro, validarFormaUrlWebhook, DestinoBloqueadoError,
} from '@/lib/webhooks/ssrf';

const BLOQUEADAS = [
  '0.0.0.1', '10.1.2.3', '100.64.0.1', '100.127.255.254', '127.0.0.1', '169.254.169.254',
  '172.16.0.1', '172.31.255.255', '192.0.0.8', '192.0.2.1', '192.168.1.1', '198.18.0.1',
  '198.19.255.255', '198.51.100.7', '203.0.113.9', '224.0.0.1', '239.255.255.255',
  '240.0.0.1', '255.255.255.255',
  '::', '::1', 'fc00::1', 'fd12:3456::1', 'fe80::1', 'ff02::1', '64:ff9b::1',
  '2002:c000:204::1', '2001:db8::1', '100::1',
  '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:10.0.0.1', '::ffff:a9fe:a9fe',
  '::ffff:0:1:2', '2001:2::1', '2001:10::1', '2001:20::1',
  '192.88.99.1', '2001::1', 'fec0::1', '3fff::1', '3fff:fff::1', '64:ff9b:1::1',
  'abc', '', '999.1.1.1',
];
const PERMITIDAS = ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111', '93.184.216.34', '::ffff:8.8.8.8'];

describe('isBlockedIp', () => {
  test.each(BLOQUEADAS)('bloquea %p', (ip) => {
    expect(isBlockedIp(ip)).toBe(true);
  });
  test.each(PERMITIDAS)('permite %p', (ip) => {
    expect(isBlockedIp(ip)).toBe(false);
  });
});

describe('assertSafeWebhookUrl', () => {
  beforeEach(() => mockDnsLookup.mockReset());

  test.each([
    ['http://example.com', /https/i],
    ['https://example.com:8443', /puerto/i],
    ['https://user:pw@example.com', /credenciales/i],
    ['https://127.0.0.1', /interna|restringida/i],
    ['https://[::1]', /interna|restringida/i],
    ['https://localhost', /local/i],
    ['https://2130706433', /interna|restringida/i],
    ['https://0x7f.1', /interna|restringida/i],
    ['https://127.1', /interna|restringida/i],
    ['https://0177.0.0.1', /interna|restringida/i],
    ['https://127.0.0.1.', /interna|restringida/i],
    ['https://[::ffff:127.0.0.1]', /interna|restringida/i],
  ])('rechaza %s', async (url, msg) => {
    const r = await assertSafeWebhookUrl(url);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(msg);
    expect(mockDnsLookup).not.toHaveBeenCalled();
  });

  test('acepta host público y puerto 443 explícito', async () => {
    mockDnsLookup.mockResolvedValue([{ address: '93.184.216.34', family: 4 }]);
    expect(await assertSafeWebhookUrl('https://example.com:443/x')).toEqual({ ok: true });
  });

  test('IP literal pública no consulta DNS', async () => {
    expect(await assertSafeWebhookUrl('https://8.8.8.8/x')).toEqual({ ok: true });
    expect(mockDnsLookup).not.toHaveBeenCalled();
  });

  test('rechaza nombre que resuelve a IP privada', async () => {
    mockDnsLookup.mockResolvedValue([{ address: '10.0.0.5', family: 4 }]);
    expect((await assertSafeWebhookUrl('https://interno.example')).ok).toBe(false);
  });

  test('rechaza si cualquiera de las direcciones es privada', async () => {
    mockDnsLookup.mockResolvedValue([
      { address: '8.8.8.8', family: 4 },
      { address: '::ffff:7f00:1', family: 6 },
    ]);
    expect((await assertSafeWebhookUrl('https://mixto.example')).ok).toBe(false);
  });

  test('rechaza si DNS falla', async () => {
    mockDnsLookup.mockRejectedValue(new Error('ENOTFOUND'));
    expect((await assertSafeWebhookUrl('https://nada.example')).ok).toBe(false);
  });
});

describe('validarFormaUrlWebhook (síncrona)', () => {
  test.each([
    'http://example.com', 'https://example.com:8443', 'https://u:p@example.com', 'https://localhost',
    'https://2130706433', 'https://0x7f.1', 'https://127.1', 'https://0177.0.0.1',
    'https://127.0.0.1.', 'https://[::ffff:127.0.0.1]', 'https://[::1]', 'no es url',
  ])('rechaza %s', (url) => {
    expect(validarFormaUrlWebhook(url).ok).toBe(false);
  });
  test('acepta host con nombre y IP pública, sin tocar DNS', () => {
    mockDnsLookup.mockClear();
    expect(validarFormaUrlWebhook('https://example.com/x').ok).toBe(true);
    expect(validarFormaUrlWebhook('https://8.8.8.8').ok).toBe(true);
    expect(mockDnsLookup).not.toHaveBeenCalled();
  });
});

describe('crearLookupSeguro', () => {
  type Dir = { address: string; family: number };
  const llamar = (resolver: () => Promise<Dir[]>, opciones: unknown) =>
    new Promise<{ err: Error | null; a?: unknown; f?: unknown }>((resolve) => {
      const lookup = crearLookupSeguro(resolver);
      (lookup as unknown as (h: string, o: unknown, cb: (e: Error | null, a?: unknown, f?: unknown) => void) => void)(
        'x.example', opciones, (err, a, f) => resolve({ err, a, f }),
      );
    });

  test('privada -> error', async () => {
    const r = await llamar(async () => [{ address: '10.0.0.5', family: 4 }], { all: true });
    expect(r.err).toBeInstanceOf(Error);
  });
  test('mezcla pública y privada -> error', async () => {
    const r = await llamar(async () => [{ address: '8.8.8.8', family: 4 }, { address: '10.0.0.5', family: 4 }], {});
    expect(r.err).toBeInstanceOf(Error);
  });
  test('sin direcciones -> error', async () => {
    expect((await llamar(async () => [], {})).err).toBeInstanceOf(Error);
  });
  test('resolver que falla -> error', async () => {
    expect((await llamar(async () => { throw new Error('boom'); }, {})).err).toBeInstanceOf(Error);
  });
  test('pública con all:true -> array', async () => {
    const dirs = [{ address: '8.8.8.8', family: 4 }];
    const r = await llamar(async () => dirs, { all: true });
    expect(r.err).toBeNull();
    expect(r.a).toEqual(dirs);
  });
  test('pública sin all -> (address, family)', async () => {
    const r = await llamar(async () => [{ address: '8.8.8.8', family: 4 }], {});
    expect(r).toEqual({ err: null, a: '8.8.8.8', f: 4 });
  });
  test('opciones numéricas (familia) -> (address, family)', async () => {
    const r = await llamar(async () => [{ address: '8.8.8.8', family: 4 }], 4);
    expect(r).toEqual({ err: null, a: '8.8.8.8', f: 4 });
  });
  test('bloqueo y ausencia de direcciones lanzan DestinoBloqueadoError', async () => {
    expect((await llamar(async () => [{ address: '10.0.0.5', family: 4 }], {})).err).toBeInstanceOf(DestinoBloqueadoError);
    expect((await llamar(async () => [], {})).err).toBeInstanceOf(DestinoBloqueadoError);
  });
  test('el error original del resolver se propaga con su code', async () => {
    const orig = Object.assign(new Error('x'), { code: 'ENOTFOUND' });
    const r = await llamar(async () => { throw orig; }, {});
    expect(r.err).toBe(orig);
  });
  test('rama con callback como segundo argumento', async () => {
    const r = await new Promise<{ err: Error | null; a?: unknown; f?: unknown }>((resolve) => {
      const lookup = crearLookupSeguro(async () => [{ address: '8.8.8.8', family: 4 }]);
      (lookup as unknown as (h: string, cb: (e: Error | null, a?: unknown, f?: unknown) => void) => void)(
        'x.example', (err, a, f) => resolve({ err, a, f }),
      );
    });
    expect(r).toEqual({ err: null, a: '8.8.8.8', f: 4 });
  });
  test('options.family filtra por familia', async () => {
    const dirs = [{ address: '8.8.8.8', family: 4 }, { address: '2606:4700:4700::1111', family: 6 }];
    const r6 = await llamar(async () => dirs, { family: 6, all: true });
    expect(r6.a).toEqual([dirs[1]]);
    const r4 = await llamar(async () => dirs, { family: 4 });
    expect(r4).toEqual({ err: null, a: '8.8.8.8', f: 4 });
    const sin = await llamar(async () => [dirs[0]], { family: 6 });
    expect(sin.err).toBeInstanceOf(DestinoBloqueadoError);
  });
  test('si el callback lanza no queda un rechazo sin manejar', async () => {
    const cb = jest.fn(() => { throw new Error('del callback'); });
    const noManejada = jest.fn();
    process.on('unhandledRejection', noManejada);
    try {
      crearLookupSeguro(async () => [{ address: '8.8.8.8', family: 4 }])('x.example', {} as never, cb as never);
      await new Promise((r) => setTimeout(r, 30));
    } finally {
      process.removeListener('unhandledRejection', noManejada);
    }
    expect(cb).toHaveBeenCalledTimes(1);
    expect(noManejada).not.toHaveBeenCalled();
  });
  test('una excepción dentro de la decisión llega como error, una sola vez', async () => {
    const cb = jest.fn();
    const malo = { get address(): string { throw new Error('boom'); }, family: 4 };
    crearLookupSeguro(async () => [malo])('x.example', {} as never, cb as never);
    await new Promise((r) => setTimeout(r, 20));
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0]).toBeInstanceOf(Error);
  });
});
