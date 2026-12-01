import type { ChatTransport, MensajeTransporte } from '@/lib/robot/chat/types';

export interface OpcionesEco {
  /** Pausa (ms) entre trozos. 0 en pruebas. */
  retardoMs?: number;
  /** Caracteres por trozo (aprox.; se corta en espacios). */
  trozo?: number;
}

function esperar(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolver, rechazar) => {
    if (signal.aborted) return rechazar(new DOMException('Cancelado', 'AbortError'));
    const t = setTimeout(() => {
      signal.removeEventListener('abort', alAbortar);
      resolver();
    }, ms);
    const alAbortar = () => {
      clearTimeout(t);
      rechazar(new DOMException('Cancelado', 'AbortError'));
    };
    signal.addEventListener('abort', alAbortar, { once: true });
  });
}

/** Parte el texto en trozos de ~`n` caracteres sin cortar palabras. */
export function trocear(texto: string, n: number): string[] {
  const trozos: string[] = [];
  let actual = '';
  for (const pieza of texto.split(/(?<=\s)/)) {
    if (actual !== '' && actual.length + pieza.length > n) {
      trozos.push(actual);
      actual = '';
    }
    actual += pieza;
  }
  if (actual) trozos.push(actual);
  return trozos;
}

/**
 * Transporte de DESARROLLO (solo el banco de pruebas): no usa ninguna API. Repite el
 * último mensaje del usuario, troceado y con pequeños retrasos, y dice que es un eco.
 */
export function crearEchoTransport({ retardoMs = 60, trozo = 12 }: OpcionesEco = {}): ChatTransport {
  return {
    desarrollo: true,
    async *enviar(historial: readonly MensajeTransporte[], { signal }) {
      const ultimo = [...historial].reverse().find((m) => m.rol === 'usuario')?.texto ?? '';
      const respuesta = `Esto es un eco sin conexión (modo desarrollo), no una respuesta real. Dijiste: "${ultimo}"`;
      for (const parte of trocear(respuesta, trozo)) {
        await esperar(retardoMs, signal);
        yield parte;
      }
    },
  };
}
