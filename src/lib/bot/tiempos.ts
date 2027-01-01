/**
 * Cronómetro de un turno del bot. Suma el tiempo de pared de cada fase —base de datos antes del modelo (`base`),
 * llamadas al modelo (`modelo`), herramientas (`herramientas`) y escrituras posteriores (`guardado`)— y marca
 * cuándo salió el primer texto y el `fin` que libera al visitante. Un grupo de consultas en paralelo se mide como
 * una sola espera: lo que cuenta es lo que el visitante aguarda, no la suma de consultas.
 *
 * El registro (`[bot] tiempos {...}`) lleva solo números y el estado del turno: ni textos, ni ids, ni datos del
 * visitante. Se lee en los registros de la función en Vercel.
 */
import type { RespuestaModelo } from '@/lib/bot/modelo';

export type FaseTiempo = 'base' | 'modelo' | 'herramientas' | 'guardado';
export type MarcaTiempo = 'primerTexto' | 'fin';

export interface LlamadaMedida {
  ms: number;
  /** Desde que empezó la llamada hasta su primer trozo de texto; null si no trajo texto o no se transmitió. */
  primerTextoMs: number | null;
  cacheLeida: number;
  cacheEscrita: number;
}

export interface TiemposTurno extends Record<FaseTiempo, number> {
  total: number;
  /** ms desde que llegó la petición hasta el primer texto emitido al visitante. */
  primerTexto: number | null;
  /** ms desde que llegó la petición hasta el `fin`. */
  fin: number | null;
  llamadas: LlamadaMedida[];
}

export interface Cronometro {
  /** ms desde que se creó el cronómetro. */
  ahora(): number;
  /** Corre `tarea` y suma su tiempo a `fase`, también si lanza. */
  medir<T>(fase: FaseTiempo, tarea: () => Promise<T>): Promise<T>;
  llamada(l: LlamadaMedida): void;
  /** Solo cuenta la primera vez. */
  marcar(marca: MarcaTiempo): void;
  resumen(): TiemposTurno;
}

const ms = (n: number): number => Math.max(0, Math.round(n));
const msONulo = (n: number | null | undefined): number | null => (n === null || n === undefined ? null : ms(n));

export function crearCronometro(reloj: () => number = () => performance.now()): Cronometro {
  const inicio = reloj();
  const fases: Record<FaseTiempo, number> = { base: 0, modelo: 0, herramientas: 0, guardado: 0 };
  const marcas: Partial<Record<MarcaTiempo, number>> = {};
  const llamadas: LlamadaMedida[] = [];
  return {
    ahora: () => reloj() - inicio,
    async medir(fase, tarea) {
      const desde = reloj();
      try {
        return await tarea();
      } finally {
        fases[fase] += reloj() - desde;
      }
    },
    llamada(l) {
      llamadas.push({ ...l, ms: ms(l.ms), primerTextoMs: msONulo(l.primerTextoMs) });
    },
    marcar(marca) {
      if (marcas[marca] === undefined) marcas[marca] = reloj() - inicio;
    },
    resumen() {
      return {
        base: ms(fases.base),
        modelo: ms(fases.modelo),
        herramientas: ms(fases.herramientas),
        guardado: ms(fases.guardado),
        total: ms(reloj() - inicio),
        primerTexto: msONulo(marcas.primerTexto),
        fin: msONulo(marcas.fin),
        llamadas: [...llamadas],
      };
    },
  };
}

/**
 * Mide una llamada al modelo: su tiempo va a la fase `modelo` y queda una entrada con la caché leída y escrita.
 * `primerTextoMs` lo da quien transmite (null si la llamada no emitió texto).
 */
export async function medirLlamada(
  c: Cronometro,
  tarea: () => Promise<RespuestaModelo>,
  primerTextoMs: () => number | null = () => null,
): Promise<RespuestaModelo> {
  const desde = c.ahora();
  let r: RespuestaModelo | null = null;
  try {
    r = await c.medir('modelo', tarea);
    return r;
  } finally {
    c.llamada({
      ms: c.ahora() - desde,
      primerTextoMs: primerTextoMs(),
      cacheLeida: r?.usage.cache_read_input_tokens ?? 0,
      cacheEscrita: r?.usage.cache_creation_input_tokens ?? 0,
    });
  }
}

/** Una línea por turno, solo números. Nunca lanza. */
export function registrarTiempos(c: Cronometro, estado: 'ok' | 'respaldo'): void {
  try {
    console.info(`[bot] tiempos ${JSON.stringify({ estado, ...c.resumen() })}`);
  } catch {
    /* el registro no puede tumbar el turno */
  }
}
