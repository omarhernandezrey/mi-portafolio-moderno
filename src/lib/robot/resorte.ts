/**
 * Dinámica de segundo orden (estilo "second order dynamics") y ruido determinista.
 * Puro y sin asignaciones por fotograma. `f` en Hz, `zeta` = amortiguamiento
 * (<1 rebota, >=1 no se pasa) y `r` = respuesta inicial (0 arranca suave, >1 se anticipa).
 *   y'' = (x + k3 x' - y - k1 y') / k2   con k1 = ζ/(πf), k2 = 1/(2πf)², k3 = rζ/(2πf)
 */

export interface ResorteOpciones {
  f: number;
  zeta: number;
  r?: number;
  inicial?: number;
}

/** Paso máximo de integración (s); se reduce si la frecuencia es alta. */
const PASO_MAX = 1 / 120;
const MAX_SUBPASOS = 64;

export class Resorte {
  valor: number;
  velocidad = 0;
  private xPrev: number;
  private readonly k1: number;
  private readonly k2: number;
  private readonly k3: number;
  private readonly paso: number;

  constructor(opts: ResorteOpciones) {
    const f = Math.max(opts.f, 1e-3);
    const zeta = Math.max(opts.zeta, 0);
    const r = opts.r ?? 0;
    this.k1 = zeta / (Math.PI * f);
    this.k2 = 1 / (2 * Math.PI * f) ** 2;
    this.k3 = (r * zeta) / (2 * Math.PI * f);
    // Euler semi-implícito: estable mientras el paso sea una fracción de sqrt(k2).
    this.paso = Math.min(PASO_MAX, 0.25 * Math.sqrt(this.k2), (0.5 * this.k2) / Math.max(this.k1, 1e-6));
    this.valor = opts.inicial ?? 0;
    this.xPrev = this.valor;
  }

  reset(valor = 0): void {
    this.valor = valor;
    this.velocidad = 0;
    this.xPrev = valor;
  }

  update(dt: number, objetivo: number): number {
    if (!Number.isFinite(objetivo)) return this.valor;
    const total = Number.isFinite(dt) ? Math.min(Math.max(dt, 0), 0.1) : 0;
    if (total <= 0) return this.valor;
    const xd = (objetivo - this.xPrev) / total;
    this.xPrev = objetivo;
    const n = Math.min(MAX_SUBPASOS, Math.max(1, Math.ceil(total / this.paso)));
    const h = total / n;
    for (let i = 0; i < n; i++) {
      this.valor += h * this.velocidad;
      this.velocidad += (h * (objetivo + this.k3 * xd - this.valor - this.k1 * this.velocidad)) / this.k2;
    }
    return this.valor;
  }
}

/** Hash entero -> -1..1, determinista. */
function hash(i: number, semilla: number): number {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul((semilla | 0) + 0x165667b1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return ((h >>> 0) / 0xffffffff) * 2 - 1;
}

/** Value noise 1D con interpolación quíntica: continuo, determinista, en -1..1. */
export function ruido1D(t: number, semilla = 0): number {
  if (!Number.isFinite(t)) return 0;
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * f * (f * (f * 6 - 15) + 10);
  const a = hash(i, semilla);
  return a + (hash(i + 1, semilla) - a) * u;
}

/** Suma de octavas de `ruido1D` normalizada a -1..1. */
export function fbm(t: number, semilla = 0, octavas = 3): number {
  let suma = 0;
  let amp = 1;
  let norma = 0;
  let frec = 1;
  for (let o = 0; o < octavas; o++) {
    suma += amp * ruido1D(t * frec, semilla + o * 101);
    norma += amp;
    amp *= 0.5;
    frec *= 2;
  }
  return norma > 0 ? suma / norma : 0;
}
