/** Agregación pura de los resultados de `scripts/bot-medir.ts`. */
import { tieneMarcaInterna } from '@/lib/bot/turno';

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
  /** Alguna llamada del turno se cortó por `max_tokens`. */
  cortada?: boolean;
}

export interface LlamadaModelo {
  stop_reason: string | null;
  usage: { output_tokens: number; cache_read_input_tokens?: number | null; cache_creation_input_tokens?: number | null };
  content?: readonly { type: string; text?: string }[];
}

export interface MedidaLlamadas {
  llamadas: number;
  cortada: boolean;
  maxTokensSalida: number;
  cacheLeida: number;
  cacheEscrita: number;
  /** Llamadas con alguna marca interna en un bloque de texto, tal como lo devolvió el modelo: las mismas formas que quita `quitarMarcasInternas`. */
  marcasInternas: number;
}

/** Medidas de las llamadas al modelo de un turno. La caché es la de la primera llamada: las siguientes la reutilizan. */
/** Una llamada tal como la devolvió el modelo, sin limpiar: para diagnosticar un turno caído o con marcas internas. */
export interface LlamadaCruda {
  stop_reason: string | null;
  tokensSalida: number;
  bloques: { tipo: string; texto?: string; caracteres?: number }[];
}

export function crudoDeLlamadas(respuestas: readonly LlamadaModelo[], maxCaracteres = 600): LlamadaCruda[] {
  return respuestas.map((r) => ({
    stop_reason: r.stop_reason,
    tokensSalida: r.usage.output_tokens,
    bloques: (r.content ?? []).map((b) =>
      b.type === 'text'
        ? { tipo: b.type, texto: (b.text ?? '').slice(0, maxCaracteres), caracteres: (b.text ?? '').length }
        : { tipo: b.type },
    ),
  }));
}

export function medirLlamadas(respuestas: readonly LlamadaModelo[]): MedidaLlamadas {
  const primera = respuestas[0];
  return {
    llamadas: respuestas.length,
    cortada: respuestas.some((r) => r.stop_reason === 'max_tokens'),
    maxTokensSalida: respuestas.reduce((m, r) => Math.max(m, r.usage.output_tokens), 0),
    cacheLeida: primera?.usage.cache_read_input_tokens ?? 0,
    cacheEscrita: primera?.usage.cache_creation_input_tokens ?? 0,
    marcasInternas: respuestas.filter((r) => r.content?.some((b) => b.type === 'text' && tieneMarcaInterna(b.text ?? ''))).length,
  };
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
  /** Turnos con alguna llamada cortada por `max_tokens`. */
  cortadas: number;
  /**
   * Respuestas caídas (regla «ninguna respuesta caída» con la que se elige el nivel): turnos en
   * respaldo por un motivo distinto de `api`, o turnos `ok` cortados (motivo `max_tokens`). Cada turno cuenta una vez.
   */
  caidas: number;
  caidasPorMotivo: Record<string, number>;
  /** Respaldos por `api` (red o proveedor): no descalifican al nivel, se repiten. */
  repetibles: number;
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
  const caidasPorMotivo: Record<string, number> = {};
  const caida = (motivo: string): void => {
    caidasPorMotivo[motivo] = (caidasPorMotivo[motivo] ?? 0) + 1;
  };
  for (const t of turnos) {
    if (t.estado === 'respaldo') {
      const motivo = t.motivo ?? 'desconocido';
      if (motivo !== 'api') caida(motivo);
    } else if (t.cortada === true) caida('max_tokens');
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
    cortadas: turnos.filter((t) => t.cortada === true).length,
    caidas: Object.values(caidasPorMotivo).reduce((s, n) => s + n, 0),
    caidasPorMotivo,
    repetibles: turnos.filter((t) => t.estado === 'respaldo' && t.motivo === 'api').length,
    modeloInesperado: idModeloEsperado
      ? turnos.filter((t) => t.modelo !== undefined && !t.modelo.startsWith(idModeloEsperado)).length
      : 0,
  };
}
