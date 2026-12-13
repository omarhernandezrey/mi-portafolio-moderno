/**
 * Transporte real del chat: habla con `POST /api/bot/chat` y va dando los
 * trozos de texto a medida que llegan. Cumple `ChatTransport`.
 *
 * Solo manda el ÚLTIMO mensaje del usuario (el servidor reconstruye el
 * historial desde su base) y el contexto de la página. Un 429 o un 5xx se
 * lanza como error: la UI lo muestra como fallo de red.
 */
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
    async *enviar(historial: readonly MensajeTransporte[], { signal }: OpcionesEnvio): AsyncGenerator<string> {
      const ultimo = [...historial].reverse().find((m) => m.rol === 'usuario');
      if (!ultimo) throw new Error('sin mensaje del usuario');
      const ctx = entorno();

      const res = await fetchFn(RUTA_CHAT_BOT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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
      if (!res.ok || !res.body) throw new Error(`chat ${res.status}`);

      const lector = res.body.getReader();
      const decodificador = new TextDecoder();
      try {
        for (;;) {
          const { done, value } = await lector.read();
          if (done) break;
          const trozo = decodificador.decode(value, { stream: true });
          if (trozo) yield trozo;
        }
        const resto = decodificador.decode();
        if (resto) yield resto;
      } finally {
        lector.releaseLock();
      }
    },
  };
}
