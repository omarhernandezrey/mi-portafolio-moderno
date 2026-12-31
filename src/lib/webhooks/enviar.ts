import { request } from 'node:https';
import { assertSafeWebhookUrl, crearLookupSeguro } from '@/lib/webhooks/ssrf';

export interface OpcionesEnvio {
  headers: Record<string, string>;
  body: string;
  /** Tiempo máximo de todo el intercambio. Por omisión 10000 ms. */
  timeoutMs?: number;
  /** Máximo de caracteres de respuesta que se conservan. Por omisión 1000. */
  maxCaracteres?: number;
}

export interface RespuestaWebhook {
  status: number;
  body: string;
}

/**
 * POST a un webhook conectando a la IP ya validada: el `lookup` seguro
 * resuelve y valida en el mismo paso que la conexión, así que no hay una
 * segunda resolución que pueda devolver otra dirección. No sigue
 * redirecciones (un 3xx se devuelve como respuesta) y limita tiempo y tamaño.
 */
export async function enviarWebhook(url: string, opciones: OpcionesEnvio): Promise<RespuestaWebhook> {
  const seguridad = await assertSafeWebhookUrl(url);
  if (!seguridad.ok) throw new Error(seguridad.error);

  const parsed = new URL(url);
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  const esIp = /^[\d.]+$/.test(hostname) || hostname.includes(':');
  const timeoutMs = opciones.timeoutMs ?? 10000;
  const maxCaracteres = opciones.maxCaracteres ?? 1000;

  return new Promise<RespuestaWebhook>((resolve, reject) => {
    let terminado = false;
    const terminar = (fn: () => void) => {
      if (terminado) return;
      terminado = true;
      clearTimeout(temporizador);
      fn();
    };

    const req = request(
      {
        method: 'POST',
        hostname,
        port: 443,
        path: `${parsed.pathname}${parsed.search}`,
        headers: { ...opciones.headers, 'Content-Length': String(Buffer.byteLength(opciones.body)) },
        lookup: crearLookupSeguro(),
        ...(esIp ? {} : { servername: hostname }),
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
            const recortado = cuerpo.slice(0, maxCaracteres);
            terminar(() => resolve({ status, body: recortado }));
            res.destroy();
          }
        });
        res.on('end', () => terminar(() => resolve({ status, body: cuerpo })));
        res.on('error', (err: Error) => terminar(() => reject(err)));
      },
    );

    const temporizador = setTimeout(() => {
      const err = new Error(`Tiempo de espera agotado (${timeoutMs} ms)`);
      terminar(() => reject(err));
      req.destroy(err);
    }, timeoutMs);

    req.on('error', (err: Error) => terminar(() => reject(err)));
    req.end(opciones.body);
  });
}
