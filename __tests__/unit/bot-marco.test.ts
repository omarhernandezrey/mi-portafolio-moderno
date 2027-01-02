/**
 * Falla 1 (segunda ronda): «Ver en vivo» de Roxana abría un visor con error, porque su demo responde
 * `X-Frame-Options: SAMEORIGIN`. El servidor comprueba ahora si cada demo admite marco antes de ofrecer el
 * visor. Aquí se prueba el analizador de cabeceras (puro) y el comprobador con su caché.
 */
import { crearComprobadorMarco, puedeEnmarcarse } from '@/lib/bot/marco';

const PADRE = 'https://omarhernandezrey.com';
const DEMO = 'https://enfermeria-roxana.vercel.app/inicio';

const cab = (h: Record<string, string>) => new Headers(h);

describe('puedeEnmarcarse', () => {
  it('sin cabeceras de marco, se puede', () => {
    expect(puedeEnmarcarse(cab({}), DEMO, PADRE)).toBe(true);
  });

  it('la cabecera real de Roxana hoy (X-Frame-Options: SAMEORIGIN) no deja', () => {
    expect(puedeEnmarcarse(cab({ 'x-frame-options': 'SAMEORIGIN' }), DEMO, PADRE)).toBe(false);
  });

  it.each(['DENY', 'deny', 'SAMEORIGIN, DENY', 'ALLOW-FROM https://omarhernandezrey.com', 'raro'])(
    'sin frame-ancestors, cualquier X-Frame-Options (%s) no deja',
    (valor) => {
      expect(puedeEnmarcarse(cab({ 'x-frame-options': valor }), DEMO, PADRE)).toBe(false);
    },
  );

  it('la cabecera pedida para Roxana deja, y manda sobre X-Frame-Options', () => {
    const csp = "frame-ancestors 'self' https://omarhernandezrey.com";
    expect(puedeEnmarcarse(cab({ 'content-security-policy': csp }), DEMO, PADRE)).toBe(true);
    expect(puedeEnmarcarse(cab({ 'content-security-policy': csp, 'x-frame-options': 'SAMEORIGIN' }), DEMO, PADRE)).toBe(true);
  });

  it.each([
    ["frame-ancestors 'none'", false],
    ["frame-ancestors 'self'", false],
    ['frame-ancestors *', true],
    ['frame-ancestors https:', true],
    ['frame-ancestors omarhernandezrey.com', true],
    ['frame-ancestors https://omarhernandezrey.com/', true],
    ['frame-ancestors https://omarhernandezrey.com:443', true],
    ['frame-ancestors https://*.omarhernandezrey.com', false],
    ['frame-ancestors https://www.omarhernandezrey.com', false],
    ['frame-ancestors http://otro.dev https://omarhernandezrey.com', true],
    ["default-src 'self'; frame-ancestors https://omarhernandezrey.com; img-src *", true],
    ["frame-ancestors https://omarhernandezrey.com 'nonce-abc'", true],
    ['frame-ancestors https://omarhernandezrey.com/solo-esta', false],
  ] as const)('%s → %s', (csp, esperado) => {
    expect(puedeEnmarcarse(cab({ 'content-security-policy': csp }), DEMO, PADRE)).toBe(esperado);
  });

  it("'self' deja cuando la demo vive en el mismo origen que el portafolio", () => {
    expect(puedeEnmarcarse(cab({ 'content-security-policy': "frame-ancestors 'self'" }), `${PADRE}/demo`, PADRE)).toBe(true);
  });

  it('con varias políticas, deben dejar todas', () => {
    const dos = "frame-ancestors https://omarhernandezrey.com, frame-ancestors 'none'";
    expect(puedeEnmarcarse(cab({ 'content-security-policy': dos }), DEMO, PADRE)).toBe(false);
  });

  it('una política sin frame-ancestors no restringe; si ninguna lo trae, decide X-Frame-Options', () => {
    expect(puedeEnmarcarse(cab({ 'content-security-policy': "default-src 'self'" }), DEMO, PADRE)).toBe(true);
    expect(
      puedeEnmarcarse(cab({ 'content-security-policy': "default-src 'self'", 'x-frame-options': 'SAMEORIGIN' }), DEMO, PADRE),
    ).toBe(false);
  });

  it('la política en modo informe no cuenta', () => {
    const h = cab({ 'content-security-policy-report-only': "frame-ancestors 'none'" });
    expect(puedeEnmarcarse(h, DEMO, PADRE)).toBe(true);
  });
});

describe('crearComprobadorMarco', () => {
  const respuesta = (h: Record<string, string>, status = 200, url = DEMO) => {
    const r = new Response('<html></html>', { status, headers: h });
    Object.defineProperty(r, 'url', { value: url });
    return r;
  };

  it('pide la demo una vez y lee las cabeceras de la respuesta final', async () => {
    const buscar = jest.fn(async () => respuesta({ 'x-frame-options': 'SAMEORIGIN' }));
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar });
    expect(await comprobar(DEMO)).toBe(false);
    expect(buscar).toHaveBeenCalledTimes(1);
    const [url, init] = buscar.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(DEMO);
    expect(init.redirect).toBe('follow');
    expect(init.signal).toBeDefined();
  });

  it('guarda el resultado: la segunda consulta no sale a la red mientras esté vigente', async () => {
    let t = 0;
    const buscar = jest.fn(async () => respuesta({}));
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar, vigenciaMs: 1000, ahora: () => t });
    expect(await comprobar(DEMO)).toBe(true);
    t = 999;
    expect(await comprobar(DEMO)).toBe(true);
    expect(buscar).toHaveBeenCalledTimes(1);
    t = 1001;
    await comprobar(DEMO);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it('dos consultas a la vez comparten la misma petición', async () => {
    const buscar = jest.fn(async () => respuesta({}));
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar });
    await Promise.all([comprobar(DEMO), comprobar(DEMO)]);
    expect(buscar).toHaveBeenCalledTimes(1);
  });

  it('una demo que responde error no se ofrece en el visor', async () => {
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar: async () => respuesta({}, 404) });
    expect(await comprobar(DEMO)).toBe(false);
  });

  it('si la red falla, no se ofrece el visor y no lanza', async () => {
    const comprobar = crearComprobadorMarco({
      origenPadre: PADRE,
      buscar: async () => {
        throw new TypeError('fetch failed');
      },
    });
    await expect(comprobar(DEMO)).resolves.toBe(false);
  });

  it('si la demo tarda más que el plazo, no se ofrece el visor', async () => {
    const buscar = (_u: string, init?: RequestInit) =>
      new Promise<Response>((_ok, mal) => {
        init?.signal?.addEventListener('abort', () => mal(new DOMException('plazo', 'AbortError')));
      });
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar, plazoMs: 20 });
    await expect(comprobar(DEMO)).resolves.toBe(false);
  });

  it('un fallo de red se recuerda menos tiempo que una respuesta: puede ser pasajero', async () => {
    let t = 0;
    let caida = true;
    const buscar = jest.fn(async () => {
      if (caida) throw new TypeError('fetch failed');
      return respuesta({});
    });
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar, vigenciaMs: 10_000, vigenciaFalloMs: 100, ahora: () => t });
    expect(await comprobar(DEMO)).toBe(false);
    caida = false;
    t = 50;
    expect(await comprobar(DEMO)).toBe(false);
    t = 101;
    expect(await comprobar(DEMO)).toBe(true);
    expect(buscar).toHaveBeenCalledTimes(2);
  });

  it('una URL que no es https no sale a la red', async () => {
    const buscar = jest.fn(async () => respuesta({}));
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar });
    expect(await comprobar('http://inseguro.dev')).toBe(false);
    expect(buscar).not.toHaveBeenCalled();
  });

  it("'self' se mide contra la URL final, tras las redirecciones", async () => {
    const buscar = async () => respuesta({ 'content-security-policy': "frame-ancestors 'self'" }, 200, `${PADRE}/demo`);
    const comprobar = crearComprobadorMarco({ origenPadre: PADRE, buscar });
    expect(await comprobar('https://corto.dev/x')).toBe(true);
  });
});
