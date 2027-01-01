/**
 * Vuelo del robot acompañante entre dos sitios de la pantalla: resorte críticamente
 * amortiguado (llega sin rebotar) y pesos de los clips `Mover_*` según la velocidad.
 * Lógica pura; px de viewport y segundos.
 */

export interface EstadoVuelo {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** Rigidez del resorte (1/s): ~0.8 s para cruzar la pantalla. */
export const OMEGA_VUELO = 6;
/** Velocidad (px/s) que equivale a peso 1 en los clips de movimiento. */
export const VELOCIDAD_PESO_MAX = 900;
/** Tolerancias para dar el vuelo por terminado. */
export const TOLERANCIA_PX = 0.5;
export const TOLERANCIA_VELOCIDAD = 8;

const finito = (n: number, defecto = 0): number => (Number.isFinite(n) ? n : defecto);
const clamp01 = (v: number): number => Math.min(Math.max(v, 0), 1);

function eje(pos: number, vel: number, objetivo: number, dt: number, omega: number): [number, number] {
  // Solución exacta del resorte crítico: estable con cualquier dt.
  const d = pos - objetivo;
  const e = Math.exp(-omega * dt);
  const tmp = (vel + omega * d) * dt;
  return [objetivo + (d + tmp) * e, (vel - omega * tmp) * e];
}

/** Avanza el vuelo `dt` segundos hacia `objetivo`. */
export function pasoVuelo(s: EstadoVuelo, objetivo: { x: number; y: number }, dt: number, omega = OMEGA_VUELO): EstadoVuelo {
  const paso = Math.min(Math.max(finito(dt), 0), 0.1);
  const [x, vx] = eje(finito(s.x), finito(s.vx), finito(objetivo.x), paso, omega);
  const [y, vy] = eje(finito(s.y), finito(s.vy), finito(objetivo.y), paso, omega);
  return { x, y, vx, vy };
}

export interface ToleranciaVuelo {
  /** px de distancia al objetivo en cada eje. */
  px: number;
  /** px/s de velocidad. */
  velocidad: number;
}

/**
 * Vuelo al centro para abrir el chat (escritorio): el visitante ya pulsó y espera la tablet. Más rígido que el
 * paseo (~0,85 s desde la esquina más lejana a 1920×1080 en lugar de ~1,6 s) y se da por llegado a 2 px: los
 * últimos 0,8 s del resorte a ω 6 solo recorrían ~29 px que nadie distingue, y al aterrizar se fija en el objetivo.
 */
export const OMEGA_APERTURA = 10;
export const TOLERANCIA_APERTURA: Readonly<ToleranciaVuelo> = { px: 2, velocidad: 30 };

const TOLERANCIA_PASEO: Readonly<ToleranciaVuelo> = { px: TOLERANCIA_PX, velocidad: TOLERANCIA_VELOCIDAD };

export function haLlegado(
  s: EstadoVuelo,
  objetivo: { x: number; y: number },
  tol: Readonly<ToleranciaVuelo> = TOLERANCIA_PASEO,
): boolean {
  return (
    Math.abs(s.x - objetivo.x) < tol.px && Math.abs(s.y - objetivo.y) < tol.px && Math.hypot(s.vx, s.vy) < tol.velocidad
  );
}

export interface PesosVuelo {
  Mover_Izquierda: number;
  Mover_Derecha: number;
  Mover_Arriba: number;
  Mover_Abajo: number;
}

/**
 * Peso de cada clip de movimiento según la velocidad en pantalla (+x derecha, +y abajo).
 * Los clips se nombran con la dirección vista por el visitante.
 */
export function pesosVuelo(vx: number, vy: number, vMax = VELOCIDAD_PESO_MAX): PesosVuelo {
  const h = clamp01(Math.abs(finito(vx)) / vMax);
  const v = clamp01(Math.abs(finito(vy)) / vMax);
  return {
    Mover_Izquierda: vx < 0 ? h : 0,
    Mover_Derecha: vx > 0 ? h : 0,
    Mover_Arriba: vy < 0 ? v : 0,
    Mover_Abajo: vy > 0 ? v : 0,
  };
}
