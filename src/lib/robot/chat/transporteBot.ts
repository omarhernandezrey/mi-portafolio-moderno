/**
 * Transporte real del chat: habla con `POST /api/bot/chat` y va dando los
 * trozos de texto a medida que llegan. Cumple `ChatTransport`.
 *
 * Pide el flujo NDJSON (`Accept`): texto, estado en vivo y tarjetas. Si el servidor responde texto plano
 * (versión vieja, respaldo), se lee como siempre: cadenas. Un flujo NDJSON que acaba sin `fin` es una
 * respuesta incompleta y se lanza como error.
 *
 * Solo manda el ÚLTIMO mensaje del usuario (el servidor reconstruye el
 * historial desde su base) y el contexto de la página. Un 429 o un 5xx se
 * lanza como error: la UI lo muestra como fallo de red.
 */
import { leerLineaNdjson, TIPO_NDJSON, type EventoBot } from '@/lib/bot/tarjetas';
import { ChatHttpError, leerReintentarEnS } from './transporte';
import type { ChatTransport, MensajeTransporte, OpcionesEnvio } from './types';

export const CLAVE_SESION_BOT = 'robot-bot-sesion:v1';
export const RUTA_CHAT_BOT = '/api/bot/chat';

export interface AlmacenSesion {
  getItem(clave: string): string | null;
  setItem(clave: string, valor: string): void;
}

export interface EntornoBot {
  pathname: string;
  referrer: string;
  idioma: 'es' | 'en';
  dispositivo: 'mobile' | 'desktop';
}

export interface OpcionesTransporteBot {
  fetchFn?: typeof fetch;
  almacen?: AlmacenSesion | null;
  entorno?: () => EntornoBot;
  generarId?: () => string;
  /** Idioma del sitio (locale de next-intl). Si falta, se deduce del navegador. */
  idioma?: 'es' | 'en';
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function almacenPorDefecto(): AlmacenSesion | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

function entornoPorDefecto(): EntornoBot {
  const lang = (typeof navigator !== 'undefined' ? navigator.language : '') || document.documentElement.lang || 'es';
  return {
    pathname: location.pathname,
    referrer: document.referrer,
    idioma: lang.toLowerCase().startsWith('en') ? 'en' : 'es',
    dispositivo: window.matchMedia('(max-width: 767px)').matches ? 'mobile' : 'desktop',
  };
}

export function crearTransporteBot(opciones: OpcionesTransporteBot = {}): ChatTransport {
  const fetchFn = opciones.fetchFn ?? ((...a: Parameters<typeof fetch>) => fetch(...a));
  const generarId = opciones.generarId ?? (() => crypto.randomUUID());
  const entorno = opciones.entorno ?? entornoPorDefecto;
  let enMemoria: string | null = null;
  // Tras `reiniciarSesion` manda este id aunque el almacén no se pueda escribir.
  let reiniciada: string | null = null;

  function sessionId(): string {
    if (reiniciada) return reiniciada;
    const almacen = opciones.almacen === undefined ? almacenPorDefecto() : opciones.almacen;
    try {
      const guardado = almacen?.getItem(CLAVE_SESION_BOT);
      if (guardado && UUID.test(guardado)) return guardado;
    } catch {
      /* almacén no disponible */
    }
    if (enMemoria) return enMemoria;
    const nuevo = generarId();
    enMemoria = nuevo;
    try {
      almacen?.setItem(CLAVE_SESION_BOT, nuevo);
    } catch {
      /* se queda en memoria */
    }
    return nuevo;
  }

  return {
    reiniciarSesion(): void {
      const nuevo = generarId();
      reiniciada = nuevo;
      enMemoria = null;
      const almacen = opciones.almacen === undefined ? almacenPorDefecto() : opciones.almacen;
      try {
        almacen?.setItem(CLAVE_SESION_BOT, nuevo);
      } catch {
        /* se queda en memoria */
      }
    },
    async *enviar(historial: readonly MensajeTransporte[], { signal }: OpcionesEnvio): AsyncGenerator<string | EventoBot> {
      const ultimo = [...historial].reverse().find((m) => m.rol === 'usuario');
      if (!ultimo) throw new Error('sin mensaje del usuario');
      const ctx = entorno();

      const res = await fetchFn(RUTA_CHAT_BOT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: `${TIPO_NDJSON}, text/plain;q=0.9` },
        body: JSON.stringify({
          sessionId: sessionId(),
          mensaje: ultimo.texto,
          pagina: ctx.pathname,
          referrer: ctx.referrer,
          idioma: opciones.idioma ?? ctx.idioma,
          dispositivo: ctx.dispositivo,
        }),
        signal,
      });
      if (!res.ok || !res.body) throw new ChatHttpError(res.status, leerReintentarEnS(res.headers.get('Retry-After')));

      const esNdjson = (res.headers.get('Content-Type') ?? '').toLowerCase().startsWith(TIPO_NDJSON);
      const lector = res.body.getReader();
      // Un decodificador por respuesta y con `stream: true`: un carácter partido entre dos trozos no se corrompe.
      const decodificador = new TextDecoder();
      try {
        if (!esNdjson) {
          for (;;) {
            const { done, value } = await lector.read();
            if (done) break;
            const trozo = decodificador.decode(value, { stream: true });
            if (trozo) yield trozo;
          }
          const resto = decodificador.decode();
          if (resto) yield resto;
          return;
        }

        let bufer = '';
        let terminado = false;
        const interpretar = function* (linea: string): Generator<string | EventoBot> {
          const evento = leerLineaNdjson(linea);
          if (!evento) return;
          if (evento.t === 'fin') terminado = true;
          yield evento.t === 'texto' ? evento.v : evento;
        };
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          bufer += decodificador.decode(value, { stream: true });
          let corte = bufer.indexOf('\n');
          while (corte !== -1) {
            const linea = bufer.slice(0, corte);
            bufer = bufer.slice(corte + 1);
            yield* interpretar(linea);
            corte = bufer.indexOf('\n');
          }
        }
        bufer += decodificador.decode();
        if (bufer.trim()) yield* interpretar(bufer);
        if (!terminado) throw new Error('chat: el flujo terminó sin `fin`');
      } finally {
        lector.releaseLock();
      }
    },
  };
}
