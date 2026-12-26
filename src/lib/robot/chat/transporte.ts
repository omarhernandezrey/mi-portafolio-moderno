import type { EventoBot } from '@/lib/bot/tarjetas';
import type { ChatTransport, MensajeTransporte } from './types';

/** Tiempo máximo (ms) sin recibir nada del transporte (se reinicia con cada trozo). */
export const TIMEOUT_TRANSPORTE_MS = 20_000;

export class ChatTimeoutError extends Error {
  constructor() {
    super('El transporte del chat no respondió a tiempo');
    this.name = 'ChatTimeoutError';
  }
}

export class ChatCanceladoError extends Error {
  constructor() {
    super('Envío cancelado');
    this.name = 'AbortError';
  }
}

export interface OpcionesConsumo {
  /** Señal del usuario (botón Cancelar, cierre, limpiar). */
  signal: AbortSignal;
  timeoutMs?: number;
}

/**
 * Envuelve el transporte combinando la señal del usuario con un timeout de inactividad
 * (20 s por defecto, reiniciado con cada trozo o evento). Aunque el transporte ignore su `signal`,
 * la espera se corta y se lanza `ChatCanceladoError` o `ChatTimeoutError`.
 */
export async function* consumirTransporte(
  transporte: ChatTransport,
  historial: readonly MensajeTransporte[],
  { signal, timeoutMs = TIMEOUT_TRANSPORTE_MS }: OpcionesConsumo,
): AsyncGenerator<string | EventoBot, void, undefined> {
  if (signal.aborted) throw new ChatCanceladoError();

  const interna = new AbortController();
  let expirado = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const armar = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      expirado = true;
      interna.abort();
    }, timeoutMs);
  };
  const alAbortarUsuario = () => interna.abort();
  signal.addEventListener('abort', alAbortarUsuario, { once: true });

  const cortada = new Promise<never>((_, rechazar) => {
    interna.signal.addEventListener(
      'abort',
      () => rechazar(expirado ? new ChatTimeoutError() : new ChatCanceladoError()),
      { once: true },
    );
  });
  cortada.catch(() => undefined); // evita "unhandled rejection" si nadie la espera

  let it: AsyncIterator<string | EventoBot> | null = null;
  try {
    it = transporte.enviar(historial, { signal: interna.signal })[Symbol.asyncIterator]();
    for (;;) {
      armar();
      const r = await Promise.race([it.next(), cortada]);
      clearTimeout(timer);
      if (r.done) return;
      yield r.value;
    }
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', alAbortarUsuario);
    if (!interna.signal.aborted) interna.abort();
    // Sin await: un iterador colgado no debe bloquear el cierre.
    if (it?.return) void Promise.resolve(it.return()).catch(() => undefined);
  }
}
