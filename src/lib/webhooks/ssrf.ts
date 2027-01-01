import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * Bloquea destinos que permitirían SSRF desde el dispatcher de webhooks
 * (red interna, loopback, link-local, rangos reservados y el endpoint de
 * metadata de la nube). Se valida la IP real, no el string de la URL.
 */
const bloqueoV4 = new net.BlockList();
for (const [red, prefijo] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['192.88.99.0', 24],
  ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) {
  bloqueoV4.addSubnet(red, prefijo, 'ipv4');
}

const bloqueoV6 = new net.BlockList();
bloqueoV6.addAddress('::', 'ipv6');
bloqueoV6.addAddress('::1', 'ipv6');
for (const [red, prefijo] of [
  ['fc00::', 7], ['fe80::', 10], ['ff00::', 8], ['64:ff9b::', 96],
  ['2002::', 16], ['2001:db8::', 32], ['100::', 64],
  ['2001::', 32], ['fec0::', 10], ['3fff::', 20], ['64:ff9b:1::', 48],
  ['::ffff:0:0:0', 96], ['2001:2::', 48], ['2001:10::', 28], ['2001:20::', 28],
] as const) {
  bloqueoV6.addSubnet(red, prefijo, 'ipv6');
}

/** Expande una IPv6 válida a sus 8 grupos de 16 bits (admite cola IPv4). */
function gruposIpv6(ip: string): number[] | null {
  let texto = ip.toLowerCase();
  const cola = texto.match(/(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (cola) {
    const [a, b, c, d] = cola.slice(1).map(Number);
    texto = texto.slice(0, texto.length - cola[0].length) +
      ((a << 8) | b).toString(16) + ':' + ((c << 8) | d).toString(16);
  }
  const partes = texto.split('::');
  if (partes.length > 2) return null;
  const izq = partes[0] ? partes[0].split(':') : [];
  const der = partes.length === 2 && partes[1] ? partes[1].split(':') : [];
  const relleno = partes.length === 2 ? 8 - izq.length - der.length : 0;
  if (relleno < 0 || (partes.length === 1 && izq.length !== 8)) return null;
  const todos = [...izq, ...Array(relleno).fill('0'), ...der].map((g) => parseInt(g, 16));
  return todos.length === 8 && todos.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff)
    ? todos
    : null;
}

export function isBlockedIp(ip: string): boolean {
  const limpia = ip.split('%')[0];
  const familia = net.isIP(limpia);

  if (familia === 4) return bloqueoV4.check(limpia, 'ipv4');

  if (familia === 6) {
    const g = gruposIpv6(limpia);
    if (!g) return true;
    // IPv4 mapeada (::ffff:a.b.c.d) o compatible (::a.b.c.d): se juzga la IPv4 interna.
    if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
      const v4 = `${g[6] >> 8}.${g[6] & 255}.${g[7] >> 8}.${g[7] & 255}`;
      return bloqueoV4.check(v4, 'ipv4');
    }
    return bloqueoV6.check(limpia, 'ipv6');
  }

  return true; // no es una IP válida -> fallar en cerrado
}

/** Destino rechazado por la política SSRF: no tiene sentido reintentarlo. */
export class DestinoBloqueadoError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'DestinoBloqueadoError';
  }
}

export interface DireccionResuelta {
  address: string;
  family: number;
}
export type Resolver = (hostname: string) => Promise<DireccionResuelta[]>;

const resolverPorDefecto: Resolver = (hostname) =>
  dns.lookup(hostname, { all: true, verbatim: true });

type Resultado = { err: Error } | { err: null; direcciones: DireccionResuelta[]; todas: boolean };

/**
 * `lookup` para `https.request`: resuelve y valida en el mismo paso en que se
 * conecta, de modo que la IP validada es la IP usada (sin segunda resolución).
 * Soporta `options.all` (autoSelectFamily de Node 20+), `options.family`,
 * `options` numérico (familia), ausente o con el callback como segundo
 * argumento.
 */
export function crearLookupSeguro(resolver: Resolver = resolverPorDefecto): net.LookupFunction {
  return (hostname, options, callback) => {
    let cb = callback;
    let opts: unknown = options;
    if (typeof opts === 'function') {
      cb = opts as typeof callback;
      opts = undefined;
    }
    if (typeof opts === 'number') opts = { family: opts };
    const o = (typeof opts === 'object' && opts !== null ? opts : {}) as { all?: boolean; family?: number | string };
    const familia = o.family === 4 || o.family === 'IPv4' ? 4 : o.family === 6 || o.family === 'IPv6' ? 6 : 0;

    const decidir = (direcciones: DireccionResuelta[]): Resultado => {
      if (!direcciones || direcciones.length === 0) {
        return { err: new DestinoBloqueadoError('El host no tiene direcciones') };
      }
      if (direcciones.some((d) => isBlockedIp(d.address))) {
        return { err: new DestinoBloqueadoError('El destino resuelve a una red interna o restringida') };
      }
      const filtradas = familia ? direcciones.filter((d) => d.family === familia) : direcciones;
      if (filtradas.length === 0) {
        return { err: new DestinoBloqueadoError('El host no tiene direcciones de la familia pedida') };
      }
      return { err: null, direcciones: filtradas, todas: o.all === true };
    };

    resolver(hostname)
      .then(decidir)
      .catch((e: unknown): Resultado => ({ err: e instanceof Error ? e : new Error('No se pudo resolver el host') }))
      .then((r) => {
        if (r.err) return cb(r.err, '');
        if (r.todas) return cb(null, r.direcciones);
        return cb(null, r.direcciones[0].address, r.direcciones[0].family);
      })
      // Una excepción del propio callback no debe quedar como rechazo sin
      // manejar; los errores de la decisión ya se entregaron arriba al callback.
      .catch(() => undefined);
  };
}

/**
 * Comprobaciones sintácticas, sin red: esquema, puerto, credenciales,
 * localhost e IP literal. Devuelve la URL ya parseada.
 */
export function validarFormaUrlWebhook(
  rawUrl: string,
): { ok: true; url: URL; hostname: string } | { ok: false; error: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, error: 'URL inválida' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Protocolo no permitido, usa https' };
  }
  if (parsed.port !== '' && parsed.port !== '443') {
    return { ok: false, error: 'Puerto no permitido, usa el 443' };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: 'La URL no puede incluir credenciales' };
  }

  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (hostname === 'localhost') {
    return { ok: false, error: 'No se permiten destinos locales' };
  }
  if (net.isIP(hostname) !== 0 && isBlockedIp(hostname)) {
    return { ok: false, error: 'El destino resuelve a una red interna o restringida' };
  }
  return { ok: true, url: parsed, hostname };
}

export async function assertSafeWebhookUrl(rawUrl: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const forma = validarFormaUrlWebhook(rawUrl);
  if (!forma.ok) return forma;

  const { hostname } = forma;
  if (net.isIP(hostname) !== 0) return { ok: true };

  let addresses: string[];
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    addresses = records.map((r) => r.address);
  } catch {
    return { ok: false, error: 'No se pudo resolver el host' };
  }

  if (addresses.length === 0 || addresses.some(isBlockedIp)) {
    return { ok: false, error: 'El destino resuelve a una red interna o restringida' };
  }

  return { ok: true };
}
