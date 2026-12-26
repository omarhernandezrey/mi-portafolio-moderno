/**
 * Agrupa filas fechadas (leads, facturas…) en una serie temporal continua, con
 * cero en los periodos sin filas. Función pura: recibe las filas ya leídas y
 * no consulta nada.
 *
 * El calendario es el de Bogotá (UTC−5, sin horario de verano): un lead de las
 * 9 de la noche cuenta en su día, no en el siguiente de UTC.
 */

/** Punto de una serie temporal: fecha de calendario `AAAA-MM-DD` y su valor. */
export interface PuntoTemporal {
  fecha: string;
  valor: number;
}

/** Fila con su instante (ISO) y, si se suma algo distinto de «una fila», su valor. */
export interface FilaFechada {
  fecha: string | null | undefined;
  /** Lo que aporta la fila al periodo; por defecto 1 (se cuentan filas). */
  valor?: number;
}

const DESFASE_BOGOTA_MS = 5 * 60 * 60 * 1000;
const DIA_MS = 24 * 60 * 60 * 1000;

const SOLO_FECHA = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Día de calendario en Bogotá de un instante; `null` si la fecha no se puede
 * leer. Una fecha sin hora (`AAAA-MM-DD`, columna `DATE`) ya es un día de
 * calendario y se devuelve tal cual: desplazarla la movería al día anterior.
 */
export function diaEnBogota(instante: Date | string): string | null {
  const ms = typeof instante === 'string' ? Date.parse(instante) : instante.getTime();
  if (!Number.isFinite(ms)) return null;
  if (typeof instante === 'string' && SOLO_FECHA.test(instante)) return instante;
  return new Date(ms - DESFASE_BOGOTA_MS).toISOString().slice(0, 10);
}

/** Desplaza una fecha de calendario `AAAA-MM-DD` tantos días (negativo = atrás). */
function desplazarDias(fecha: string, dias: number): string {
  return new Date(Date.parse(`${fecha}T00:00:00Z`) + dias * DIA_MS).toISOString().slice(0, 10);
}

/** Suma por clave de periodo; `recorte` es cuántos caracteres del día forman la clave (10 día, 7 mes). */
function sumarPorPeriodo(filas: readonly FilaFechada[], recorte: 7 | 10): Map<string, number> {
  const sumas = new Map<string, number>();
  for (const fila of filas) {
    if (!fila.fecha) continue;
    const dia = diaEnBogota(fila.fecha);
    if (!dia) continue;
    const clave = dia.slice(0, recorte);
    const aporte = typeof fila.valor === 'number' && Number.isFinite(fila.valor) ? fila.valor : fila.valor === undefined ? 1 : 0;
    sumas.set(clave, (sumas.get(clave) ?? 0) + aporte);
  }
  return sumas;
}

/** Filas que devuelve como máximo una lectura de PostgREST sin paginar. */
export const TOPE_DE_LECTURA = 1000;

/**
 * Hasta dónde llega con certeza una lectura sin paginar, ordenada de la más
 * reciente a la más antigua. `null` = trajo menos filas que el tope, así que
 * está todo el histórico. Si no, devuelve el día de la fila más antigua: de ahí
 * hacia atrás (ese día incluido, que puede venir a medias) pueden faltar filas.
 */
export function diaCubiertoDesde(filas: readonly FilaFechada[], tope: number = TOPE_DE_LECTURA): string | null {
  if (filas.length < tope) return null;
  let masAntiguo: string | null = null;
  for (const fila of filas) {
    const dia = fila.fecha ? diaEnBogota(fila.fecha) : null;
    if (dia && (masAntiguo === null || dia < masAntiguo)) masAntiguo = dia;
  }
  return masAntiguo;
}

/** ¿Toda la serie cae después del límite de `diaCubiertoDesde`? Una serie a medias no se grafica. */
export function serieCubierta(serie: readonly PuntoTemporal[], desde: string | null): boolean {
  if (desde === null) return true;
  return serie.length > 0 && serie[0].fecha > desde;
}

/** Serie de los últimos `dias` días, hoy incluido. */
export function serieDiaria(filas: readonly FilaFechada[], dias: number, hoy: Date = new Date()): PuntoTemporal[] {
  const ultimo = diaEnBogota(hoy);
  if (!ultimo || dias <= 0) return [];
  const sumas = sumarPorPeriodo(filas, 10);
  return Array.from({ length: dias }, (_, i) => {
    const fecha = desplazarDias(ultimo, i - (dias - 1));
    return { fecha, valor: sumas.get(fecha) ?? 0 };
  });
}

/**
 * Serie de los últimos `semanas` tramos de 7 días; el último termina hoy, así
 * todos los puntos son comparables (ninguno es una semana a medias). La fecha
 * de cada punto es el primer día de su tramo.
 */
export function serieSemanal(filas: readonly FilaFechada[], semanas: number, hoy: Date = new Date()): PuntoTemporal[] {
  const diaria = serieDiaria(filas, semanas * 7, hoy);
  const out: PuntoTemporal[] = [];
  for (let i = 0; i < diaria.length; i += 7) {
    const tramo = diaria.slice(i, i + 7);
    out.push({ fecha: tramo[0].fecha, valor: tramo.reduce((s, p) => s + p.valor, 0) });
  }
  return out;
}

/**
 * Serie de los últimos `meses` meses de calendario, el actual incluido (y, por
 * tanto, aún en curso). La fecha de cada punto es el día 1 de su mes.
 */
export function serieMensual(filas: readonly FilaFechada[], meses: number, hoy: Date = new Date()): PuntoTemporal[] {
  const ultimo = diaEnBogota(hoy);
  if (!ultimo || meses <= 0) return [];
  const sumas = sumarPorPeriodo(filas, 7);
  const anio = Number(ultimo.slice(0, 4));
  const mes = Number(ultimo.slice(5, 7)) - 1;
  return Array.from({ length: meses }, (_, i) => {
    const clave = new Date(Date.UTC(anio, mes - (meses - 1 - i), 1)).toISOString().slice(0, 7);
    return { fecha: `${clave}-01`, valor: sumas.get(clave) ?? 0 };
  });
}
