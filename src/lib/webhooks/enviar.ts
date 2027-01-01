import net from 'node:net';
import { request } from 'node:https';
import { crearLookupSeguro, validarFormaUrlWebhook, DestinoBloqueadoError, type Resolver } from '@/lib/webhooks/ssrf';

export interface OpcionesEnvio {
  headers: Record<string, string>;
  body: string;
  /** Plazo único de todo el envío (validación, conexión y cuerpo). Por omisión 10000 ms. */
  timeoutMs?: number;
  /** Máximo de caracteres de respuesta que se conservan. Por omisión 1000. */
  maxCaracteres?: number;
  /** Solo para pruebas: sustituye al resolver DNS del lookup seguro. */
  resolver?: Resolver;
}

export interface RespuestaWebhook {
  status: number;
  body: string;
}

const MENSAJE_GENERICO = 'Error de red al enviar el webhook';

/**
 * Traduce un error de envío a un texto en español sin detalles de red (ni
 * IPs ni nombres del certificado), apto para guardar en `webhook_logs.error`
 * o devolver al panel.
 */
export function mensajeErrorEnvio(err: unknown): string {
  if (err instanceof DestinoBloqueadoError) return err.message;
  const code = typeof err === 'object' && err !== null ? (err as { code?: unknown }).code : undefined;
  if (typeof code !== 'string') return MENSAJE_GENERICO;
  if (code === 'ECONNREFUSED') return 'Conexión rechazada por el destino';
  if (code === 'ETIMEDOUT') return 'Tiempo de espera agotado';
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'No se pudo resolver el dominio';
  if (
    code.startsWith('CERT_') ||
    code === 'ERR_TLS_CERT_ALTNAME_INVALID' ||
    code === 'DEPTH_ZERO_SELF_SIGNED_CERT' ||
    code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE' ||
    code === 'SELF_SIGNED_CERT_IN_CHAIN'
  ) {
    return 'Certificado TLS no válido';
  }
  return MENSAJE_GENERICO;
}

/**
 * POST a un webhook conectando a la IP ya validada: el `lookup` seguro
 * resuelve y valida en el mismo paso que la conexión, así que no hay una
 * segunda resolución que pueda devolver otra dirección. `agent: false` evita
 * el pool compartido y cualquier proxy de entorno. No sigue redirecciones (un
 * 3xx se devuelve como respuesta) y un único plazo cubre todo el intercambio.
 */
export function enviarWebhook(url: string, opciones: OpcionesEnvio): Promise<RespuestaWebhook> {
  const timeoutMs = opciones.timeoutMs ?? 10000;
  const maxCaracteres = opciones.maxCaracteres ?? 1000;

  return new Promise<RespuestaWebhook>((resolve, reject) => {
    let terminado = false;
    let req: ReturnType<typeof request> | undefined;

    // El plazo arranca antes de cualquier validación o DNS.
    const temporizador = setTimeout(() => {
      const err = Object.assign(new Error(`Tiempo de espera agotado (${timeoutMs} ms)`), { code: 'ETIMEDOUT' });
      terminar(() => reject(err));
      req?.destroy(err);
    }, timeoutMs);

    const terminar = (fn: () => void) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(temporizador);
      fn();
    };

    const forma = validarFormaUrlWebhook(url);
    if (!forma.ok) {
      terminar(() => reject(new DestinoBloqueadoError(forma.error)));
      return;
    }
    const { url: parsed, hostname } = forma;
    const nombre = hostname.replace(/\.$/, '');

    try {
      req = request(
        {
          method: 'POST',
          hostname,
          port: 443,
          path: `${parsed.pathname}${parsed.search}`,
          headers: {
            ...opciones.headers,
            'Accept-Encoding': 'identity',
            'Content-Length': String(Buffer.byteLength(opciones.body)),
          },
          agent: false,
          lookup: crearLookupSeguro(opciones.resolver),
          ...(net.isIP(hostname) !== 0 ? {} : { servername: nombre }),
        },
        (res) => {
          const status = res.statusCode ?? 0;
          let cuerpo = '';
          res.setEncoding('utf8');
          res.on('data', (trozo: string) => {
            if (terminado) return;
            cuerpo += trozo;
            if (cuerpo.length >= maxCaracteres) {
              // Suficiente para el log: se corta y se cierra el socket sin error.
              // Sin sustituto alto suelto al final (emoji partido): rompería el insert del log.
              const recortado = cuerpo.slice(0, maxCaracteres).replace(/[\uD800-\uDBFF]$/, '');
              terminar(() => resolve({ status, body: recortado }));
              res.destroy();
            }
          });
          res.on('end', () => terminar(() => resolve({ status, body: cuerpo })));
          res.on('error', (err: Error) => terminar(() => reject(err)));
        },
      );

      req.on('error', (err: Error) => terminar(() => reject(err)));
      req.end(opciones.body);
    } catch (err) {
      // `request` puede lanzar de forma síncrona (p. ej. cabecera inválida).
      terminar(() => reject(new Error(mensajeErrorEnvio(err))));
    }
  });
}
