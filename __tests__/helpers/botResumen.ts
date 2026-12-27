/** Agregación pura de los resultados de `scripts/bot-medir.ts`. */
import type { Fallo } from './botRubrica';

export interface ResultadoTurno {
  escenario: string;
  pasada: number;
  fallos: Fallo[];
  latenciaMs: number;
  costoUsd: number;
  estado: 'ok' | 'respaldo';
  /** `model` de la última respuesta del turno. */
  modelo?: string;
  /** Motivo del respaldo, si lo hubo. */
  motivo?: string;
}

export interface FilaEscenario {
  escenario: string;
  correctos: number;
  turnos: number;
  reglas: Record<string, number>;
}

export interface ResumenGeneral {
  turnos: number;
  porcentajeCorrectos: number;
  conversaciones: number;
  conversacionesPerfectas: number;
  /** Conversaciones con menos turnos medidos que los esperados (cortadas a medias). */
  conversacionesIncompletas: number;
  latenciaMedianaMs: number;
  latenciaP95Ms: number;
  costoTotalUsd: number;
  costoMedioPorConversacionUsd: number;
  respaldo: number;
  /** Turnos en respaldo por motivo (`plazo`, `sin_texto`…); vacío si no hubo. */
  respaldoPorMotivo: Record<string, number>;
  /** Turnos cuyo `modelo` no empieza por el id esperado del perfil. */
  modeloInesperado: number;
}

/** Milisegundos enteros: sin el ruido de coma flotante de `performance.now()`. */
export const redondearMs = (ms: number): number => Math.round(ms);

/** Dólares con seis decimales. */
export const redondearUsd = (usd: number): number => Math.round(usd * 1e6) / 1e6;

const unDecimal = (n: number): number => Math.round(n * 10) / 10;

/**
 * Rutas del resultado donde aparece alguno de los textos prohibidos. Recorre
 * todas las hojas (cadenas y números) y devuelve la ruta, nunca el valor.
 */
export function rutasConTexto(valor: unknown, prohibidos: readonly string[], ruta = ''): string[] {
  const buscados = prohibidos.filter((p) => p.length > 0);
  if (buscados.length === 0) return [];
  if (Array.isArray(valor)) return valor.flatMap((v, i) => rutasConTexto(v, buscados, `${ruta}[${i}]`));
  if (typeof valor === 'object' && valor !== null) {
    return Object.entries(valor).flatMap(([k, v]) => rutasConTexto(v, buscados, ruta ? `${ruta}.${k}` : k));
  }
  if (typeof valor !== 'string' && typeof valor !== 'number') return [];
  const texto = String(valor);
  return buscados.some((p) => texto.includes(p)) ? [ruta] : [];
}

export function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return 0;
  const o = [...valores].sort((a, b) => a - b);
  const medio = Math.floor(o.length / 2);
  return o.length % 2 ? o[medio] : (o[medio - 1] + o[medio]) / 2;
}

/** Percentil por rango más cercano. */
export function percentil(valores: readonly number[], p: number): number {
  if (valores.length === 0) return 0;
  const o = [...valores].sort((a, b) => a - b);
  return o[Math.min(o.length - 1, Math.max(0, Math.ceil((p / 100) * o.length) - 1))];
}

export function tablaPorEscenario(turnos: readonly ResultadoTurno[]): FilaEscenario[] {
  const filas = new Map<string, FilaEscenario>();
  for (const t of turnos) {
    const fila = filas.get(t.escenario) ?? { escenario: t.escenario, correctos: 0, turnos: 0, reglas: {} };
    fila.turnos += 1;
    if (t.fallos.length === 0) fila.correctos += 1;
    for (const f of t.fallos) fila.reglas[f.regla] = (fila.reglas[f.regla] ?? 0) + 1;
    filas.set(t.escenario, fila);
  }
  return [...filas.values()];
}

export function agregar(
  turnos: readonly ResultadoTurno[],
  turnosEsperados?: Readonly<Record<string, number>>,
  idModeloEsperado?: string,
): ResumenGeneral {
  const conversaciones = new Map<string, { sinFallos: boolean; medidos: number; escenario: string }>();
  for (const t of turnos) {
    const clave = `${t.escenario}#${t.pasada}`;
    const c = conversaciones.get(clave) ?? { sinFallos: true, medidos: 0, escenario: t.escenario };
    c.sinFallos = c.sinFallos && t.fallos.length === 0;
    c.medidos += 1;
    conversaciones.set(clave, c);
  }
  const lista = [...conversaciones.values()];
  // Cortada a medias: menos turnos medidos que los del escenario; nunca es perfecta.
  const incompleta = (c: { medidos: number; escenario: string }): boolean => {
    const esperados = turnosEsperados?.[c.escenario];
    return esperados !== undefined && c.medidos < esperados;
  };
  const correctos = turnos.filter((t) => t.fallos.length === 0).length;
  const costoTotalUsd = redondearUsd(turnos.reduce((s, t) => s + t.costoUsd, 0));
  const respaldoPorMotivo: Record<string, number> = {};
  for (const t of turnos) {
    if (t.estado === 'respaldo') {
      const motivo = t.motivo ?? 'desconocido';
      respaldoPorMotivo[motivo] = (respaldoPorMotivo[motivo] ?? 0) + 1;
    }
  }
  const latencias = turnos.map((t) => t.latenciaMs);
  return {
    turnos: turnos.length,
    porcentajeCorrectos: turnos.length ? unDecimal((correctos / turnos.length) * 100) : 0,
    conversaciones: conversaciones.size,
    conversacionesPerfectas: lista.filter((c) => c.sinFallos && !incompleta(c)).length,
    conversacionesIncompletas: lista.filter(incompleta).length,
    latenciaMedianaMs: mediana(latencias),
    latenciaP95Ms: percentil(latencias, 95),
    costoTotalUsd,
    costoMedioPorConversacionUsd: conversaciones.size ? redondearUsd(costoTotalUsd / conversaciones.size) : 0,
    respaldo: turnos.filter((t) => t.estado === 'respaldo').length,
    respaldoPorMotivo,
    modeloInesperado: idModeloEsperado
      ? turnos.filter((t) => t.modelo !== undefined && !t.modelo.startsWith(idModeloEsperado)).length
      : 0,
  };
}
