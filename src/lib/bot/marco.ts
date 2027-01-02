/**
 * ¿Se puede mostrar una demo dentro del visor de la tablet?
 *
 * Un sitio que responde `X-Frame-Options` o `Content-Security-Policy: frame-ancestors` sin incluir al
 * portafolio no carga en un `<iframe>`: el navegador pinta su página de error y, aun así, dispara `load`, así
 * que el cliente no puede saberlo. Lo decide el servidor antes de ofrecer «Ver en vivo» (falla 1 de la segunda
 * ronda: la demo de Roxana respondía `X-Frame-Options: SAMEORIGIN`).
 *
 * Criterio conservador: ante la duda, no hay visor y la tarjeta ofrece abrir la demo en una pestaña nueva.
 */

/** Lo único que se lee de una respuesta: sus cabeceras. */
interface Cabeceras {
  get(nombre: string): string | null;
}

const puerto = (u: URL): string => u.port || (u.protocol === 'https:' ? '443' : u.protocol === 'http:' ? '80' : '');

/** Una fuente de `frame-ancestors` frente al origen que quiere enmarcar. */
function fuenteAdmite(fuente: string, padre: URL, demo: URL): boolean {
  const f = fuente.toLowerCase();
  if (f === '*') return padre.protocol === 'https:' || padre.protocol === 'http:';
  if (f === "'self'") return padre.origin === demo.origin;
  // Esquema solo («https:»). «http:» también admite https (se considera una mejora del mismo esquema).
  if (/^[a-z][a-z0-9+.-]*:$/u.test(f)) return f === padre.protocol || (f === 'http:' && padre.protocol === 'https:');
  // Palabras clave, nonces y hashes no valen en frame-ancestors: no admiten a nadie.
  if (f.startsWith("'")) return false;

  const m = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(\*\.)?([a-z0-9.-]+)(?::(\d+|\*))?(\/.*)?$/u.exec(f);
  if (!m) return false;
  const [, esquema, comodin, host, port, ruta] = m;
  if (esquema && esquema !== padre.protocol.slice(0, -1) && !(esquema === 'http' && padre.protocol === 'https:')) return false;
  if (!esquema && padre.protocol !== 'https:' && padre.protocol !== 'http:') return false;
  const hostPadre = padre.hostname.toLowerCase();
  if (comodin ? !hostPadre.endsWith(`.${host}`) : hostPadre !== host) return false;
  if (port && port !== '*' && port !== puerto(padre)) return false;
  if (!port && padre.port && padre.port !== (padre.protocol === 'https:' ? '443' : '80')) return false;
  // Una ruta restringe a páginas concretas del portafolio: solo se acepta la raíz, que las cubre todas.
  if (ruta && ruta !== '/') return false;
  return true;
}

/**
 * Lee las cabeceras de la respuesta final de la demo y dice si `origenPadre` puede mostrarla en un marco.
 *
 * - Si alguna política CSP trae `frame-ancestors`, mandan ellas y `X-Frame-Options` se ignora (así lo hacen los
 *   navegadores). Con varias políticas, deben admitir todas.
 * - Sin `frame-ancestors`, cualquier `X-Frame-Options` se toma como «no» (incluido `ALLOW-FROM`, obsoleto).
 * - La política en modo informe (`-Report-Only`) no bloquea y no cuenta.
 */
export function puedeEnmarcarse(cabeceras: Cabeceras, urlDemo: string, origenPadre: string): boolean {
  let padre: URL;
  let demo: URL;
  try {
    padre = new URL(origenPadre);
    demo = new URL(urlDemo);
  } catch {
    return false;
  }

  const directivas = (cabeceras.get('content-security-policy') ?? '')
    .split(',')
    .map((politica) =>
      politica
        .split(';')
        .map((d) => d.trim().split(/\s+/u))
        .find(([nombre]) => nombre?.toLowerCase() === 'frame-ancestors'),
    )
    .filter((d): d is string[] => d !== undefined);

  if (directivas.length > 0) {
    return directivas.every(([, ...fuentes]) => {
      const validas = fuentes.filter((f) => f.length > 0);
      if (validas.length === 0 || validas.some((f) => f.toLowerCase() === "'none'")) return false;
      return validas.some((f) => fuenteAdmite(f, padre, demo));
    });
  }

  const xfo = cabeceras.get('x-frame-options');
  return xfo === null || xfo.trim() === '';
}

export interface OpcionesComprobador {
  /** Origen que enmarca: el del portafolio. */
  origenPadre: string;
  buscar?: (url: string, init?: RequestInit) => Promise<Response>;
  /** Plazo de la petición. Vencido, no hay visor. */
  plazoMs?: number;
  /** Cuánto vale un resultado antes de volver a preguntar. */
  vigenciaMs?: number;
  /** Cuánto vale un fallo de red o un plazo vencido: menos, porque puede ser pasajero. */
  vigenciaFalloMs?: number;
  ahora?: () => number;
  /** Tope de demos recordadas (la vitrina tiene seis). */
  maxEntradas?: number;
}

/**
 * Devuelve `(url) => Promise<boolean>`: pide la demo (siguiendo redirecciones, sin leer el cuerpo) y aplica
 * `puedeEnmarcarse` a la respuesta final. Recuerda cada resultado durante `vigenciaMs` y comparte la petición
 * si llegan dos consultas a la vez, para que la tarjeta no añada espera al turno. Nunca lanza: ante error de
 * red, plazo vencido o respuesta de error, contesta `false`.
 */
export function crearComprobadorMarco(op: OpcionesComprobador): (url: string) => Promise<boolean> {
  const buscar = op.buscar ?? ((url: string, init?: RequestInit) => fetch(url, init));
  const plazoMs = op.plazoMs ?? 1500;
  const vigenciaMs = op.vigenciaMs ?? 30 * 60_000;
  const vigenciaFalloMs = Math.min(op.vigenciaFalloMs ?? 60_000, vigenciaMs);
  const ahora = op.ahora ?? (() => Date.now());
  const maxEntradas = op.maxEntradas ?? 32;
  const memoria = new Map<string, { valor: Promise<boolean>; hasta: number }>();

  async function consultar(url: string): Promise<{ valor: boolean; fallo: boolean }> {
    try {
      const res = await buscar(url, {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store',
        signal: AbortSignal.timeout(plazoMs),
        headers: { accept: 'text/html' },
      });
      // El cuerpo no hace falta: se suelta sin leerlo.
      void res.body?.cancel().catch(() => undefined);
      if (!res.ok) return { valor: false, fallo: false };
      return { valor: puedeEnmarcarse(res.headers, res.url || url, op.origenPadre), fallo: false };
    } catch {
      return { valor: false, fallo: true };
    }
  }

  return (url: string) => {
    let https = false;
    try {
      https = new URL(url).protocol === 'https:';
    } catch {
      https = false;
    }
    if (!https) return Promise.resolve(false);

    const t = ahora();
    const guardado = memoria.get(url);
    if (guardado && guardado.hasta > t) return guardado.valor;

    const entrada = { valor: Promise.resolve(false), hasta: t + vigenciaMs };
    entrada.valor = consultar(url).then((r) => {
      if (r.fallo) entrada.hasta = t + vigenciaFalloMs;
      return r.valor;
    });
    memoria.delete(url);
    memoria.set(url, entrada);
    while (memoria.size > maxEntradas) memoria.delete(memoria.keys().next().value as string);
    return entrada.valor;
  };
}
