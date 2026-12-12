/**
 * Mirada: objetivo normalizado (-1..1, relativo al robot; x positivo = derecha
 * de la pantalla, y positivo = abajo) -> giro/inclinación de la cabeza (rad) y
 * pesos `mirada_*` de los ojos. La cabeza se retoca DESPUÉS del mixer
 * (`applyHead`) y `frameLoop` la restaura cada fotograma: nada se acumula.
 *
 * Actuación (desactivada con `setReducido(true)`, que deja el seguimiento exponencial simple):
 *  - los ojos hacen sacadas: mantienen una fijación y saltan a ella muy rápido (k 40);
 *  - micro-sacadas: pequeños desvíos aleatorios alrededor de la fijación;
 *  - la cabeza es un resorte (llega después de los ojos y se pasa un poco) y se ladea con el giro.
 */
import { Euler, Quaternion, type Object3D } from 'three';
import { contrato } from './contract';
import { clamp, entre, suavizar, type Rng } from './mathUtil';
import { Resorte } from './resorte';
import type { PesosMirada } from './faceController';

/** Suavizado de la cabeza (1/s), del LEEME: `v += (obj - v) * (1 - exp(-8 dt))`. */
export const SUAVIZADO_CABEZA = 8;
/** Los ojos llegan antes que la cabeza. */
export const SUAVIZADO_OJOS = 14;
/** Sin movimiento de cursor durante este tiempo (s) el objetivo vuelve a 0. */
export const SIN_CURSOR_S = 4;

/** Sacada: los ojos van a la fijación en ~60 ms. */
export const SUAVIZADO_SACADA = 40;
/** Si el objetivo se aleja más de esto (normalizado) de la fijación, la fijación salta al objetivo. */
export const UMBRAL_SACADA = 0.08;
/** Una sacada de más amplitud que esto dispara un parpadeo. */
export const AMPLITUD_PARPADEO = 0.5;
export const MICRO_MIN_S = 0.4;
export const MICRO_MAX_S = 1.5;
export const MICRO_AMP_MIN = 0.03;
export const MICRO_AMP_MAX = 0.05;
/** Resorte de la cabeza: llega tras los ojos y se pasa un poco. */
export const CABEZA_F = 1.6;
export const CABEZA_ZETA = 0.75;
/** Ladeo (roll) por cada radián de giro. */
export const LADEO_POR_GIRO = -0.12;

const GRAD = Math.PI / 180;

export interface GazeOptions {
  rng?: Rng;
  /** Se llama con la amplitud (normalizada) de cada sacada grande (> 0.5). */
  onSacada?: (amplitud: number) => void;
}

export interface Limites {
  cabeza_giro: number;
  cabeza_inclinacion: number;
  ojos: number;
}

/** Cursor (px) -> objetivo -1..1 relativo al centro del robot; ±1 en el borde más lejano de la ventana. */
export function normalizarCursor(
  clientX: number,
  clientY: number,
  centro: { x: number; y: number },
  viewport: { ancho: number; alto: number },
): { x: number; y: number } {
  const radioX = Math.max(centro.x, viewport.ancho - centro.x, 1);
  const radioY = Math.max(centro.y, viewport.alto - centro.y, 1);
  return { x: clamp((clientX - centro.x) / radioX, -1, 1), y: clamp((clientY - centro.y) / radioY, -1, 1) };
}

export class GazeController {
  private readonly velAngular = { giro: 0, inclinacion: 0 };
  private objX = 0;
  private objY = 0;
  private tieneObjetivo = false;
  private sinCursor = Infinity;
  /** Mirada de reposo (p. ej. "mirar la tablet"): no cuenta como cursor. */
  private reposo: { x: number; y: number } | null = null;
  private habilitado = true;
  private giro = 0;
  private inclinacion = 0;
  private ojosX = 0;
  private ojosY = 0;
  private reducido = false;
  private fijX = 0;
  private fijY = 0;
  private microX = 0;
  private microY = 0;
  private microEn: number;
  private readonly rng: Rng;
  private readonly resorteGiro = new Resorte({ f: CABEZA_F, zeta: CABEZA_ZETA });
  private readonly resorteInclinacion = new Resorte({ f: CABEZA_F, zeta: CABEZA_ZETA });
  private onSacada: ((amplitud: number) => void) | undefined;
  private readonly euler = new Euler(0, 0, 0, 'YXZ');
  private readonly q = new Quaternion();

  constructor(
    private readonly limites: Limites = contrato.limites,
    opciones: GazeOptions = {},
  ) {
    this.rng = opciones.rng ?? Math.random;
    this.onSacada = opciones.onSacada;
    this.microEn = entre(this.rng, MICRO_MIN_S, MICRO_MAX_S);
  }

  /** Cambia el aviso de sacada grande (el rig lo cablea al parpadeo). */
  setOnSacada(cb: ((amplitud: number) => void) | undefined): void {
    this.onSacada = cb;
  }

  /** Movimiento reducido: sin sacadas, micro-sacadas, resorte ni ladeo (seguimiento exponencial simple). */
  setReducido(activo: boolean): void {
    if (this.reducido === activo) return;
    this.reducido = activo;
    // La cabeza y los ojos continúan desde donde están: sin saltos al cambiar de modo.
    this.resorteGiro.reset(this.giro);
    this.resorteInclinacion.reset(this.inclinacion);
    this.fijX = this.ojosX;
    this.fijY = this.ojosY;
    this.microX = 0;
    this.microY = 0;
  }

  setTarget(x: number, y: number): void {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    this.objX = clamp(x, -1, 1);
    this.objY = clamp(y, -1, 1);
    this.tieneObjetivo = true;
    this.sinCursor = 0;
  }

  /** Objetivo 0 (modo táctil, cursor fuera de la ventana). */
  clearTarget(): void {
    this.objX = 0;
    this.objY = 0;
    this.tieneObjetivo = false;
    this.sinCursor = Infinity;
  }

  /** Objetivo propio del robot cuando no hay cursor (lo usa `idle`). No dispara CURSOR_ACTIVO. */
  setReposo(x: number, y: number): void {
    this.reposo = { x: clamp(x, -1, 1), y: clamp(y, -1, 1) };
  }

  clearReposo(): void {
    this.reposo = null;
  }

  setEnabled(activo: boolean): void {
    this.habilitado = activo;
    if (!activo) {
      this.clearTarget();
      this.reposo = null;
    }
  }

  /** Hay un cursor reciente que se está siguiendo. */
  cursorActivo(): boolean {
    return this.habilitado && this.tieneObjetivo && this.sinCursor < SIN_CURSOR_S;
  }

  tick(dt: number): void {
    this.sinCursor += dt;
    const activo = this.cursorActivo();
    if (!activo) this.tieneObjetivo = false;
    const x = activo ? this.objX : (this.reposo?.x ?? 0);
    const y = activo ? this.objY : (this.reposo?.y ?? 0);
    const giroObj = x * this.limites.cabeza_giro * GRAD;
    const inclObj = y * this.limites.cabeza_inclinacion * GRAD;
    if (this.reducido) {
      this.giro = suavizar(this.giro, giroObj, SUAVIZADO_CABEZA, dt);
      this.inclinacion = suavizar(this.inclinacion, inclObj, SUAVIZADO_CABEZA, dt);
      this.ojosX = suavizar(this.ojosX, x, SUAVIZADO_OJOS, dt);
      this.ojosY = suavizar(this.ojosY, y, SUAVIZADO_OJOS, dt);
      return;
    }
    this.sacadas(x, y, dt);
    const maxG = this.limites.cabeza_giro * GRAD;
    const maxI = this.limites.cabeza_inclinacion * GRAD;
    this.giro = clamp(this.resorteGiro.update(dt, giroObj), -maxG, maxG);
    this.inclinacion = clamp(this.resorteInclinacion.update(dt, inclObj), -maxI, maxI);
    this.ojosX = clamp(suavizar(this.ojosX, this.fijX + this.microX, SUAVIZADO_SACADA, dt), -1, 1);
    this.ojosY = clamp(suavizar(this.ojosY, this.fijY + this.microY, SUAVIZADO_SACADA, dt), -1, 1);
  }

  /** Fijación + micro-sacadas. Sin asignaciones. */
  private sacadas(x: number, y: number, dt: number): void {
    const amplitud = Math.hypot(x - this.fijX, y - this.fijY);
    if (amplitud > UMBRAL_SACADA) {
      this.fijX = x;
      this.fijY = y;
      this.microX = 0;
      this.microY = 0;
      this.microEn = entre(this.rng, MICRO_MIN_S, MICRO_MAX_S);
      if (amplitud > AMPLITUD_PARPADEO) this.onSacada?.(amplitud);
      return;
    }
    this.microEn -= dt;
    if (this.microEn > 0) return;
    this.microEn = entre(this.rng, MICRO_MIN_S, MICRO_MAX_S);
    const ang = this.rng() * Math.PI * 2;
    const mag = entre(this.rng, MICRO_AMP_MIN, MICRO_AMP_MAX);
    this.microX = Math.cos(ang) * mag;
    this.microY = Math.sin(ang) * mag;
  }

  /** Multiplica el cuaternión de la cabeza (ya con lo que dejó el mixer). */
  applyHead(cabeza: Pick<Object3D, 'quaternion'>): void {
    this.euler.set(this.inclinacion, this.giro, this.reducido ? 0 : this.giro * LADEO_POR_GIRO, 'YXZ');
    cabeza.quaternion.multiply(this.q.setFromEuler(this.euler));
  }

  eyeWeights(): PesosMirada {
    const m = this.limites.ojos;
    return {
      derecha: Math.max(0, this.ojosX) * m,
      izquierda: Math.max(0, -this.ojosX) * m,
      abajo: Math.max(0, this.ojosY) * m,
      arriba: Math.max(0, -this.ojosY) * m,
    };
  }

  /** Velocidad angular de la cabeza (rad/s); 0 en movimiento reducido. La usa la antena. */
  velocidadAngular(): { giro: number; inclinacion: number } {
    // Objeto reutilizado: sin asignaciones por fotograma (el llamador no debe conservarlo).
    this.velAngular.giro = this.reducido ? 0 : this.resorteGiro.velocidad;
    this.velAngular.inclinacion = this.reducido ? 0 : this.resorteInclinacion.velocidad;
    return this.velAngular;
  }

  /** Giro/inclinación actuales en radianes (y en grados para el lab). */
  estado(): { giro: number; inclinacion: number; giroGrados: number; inclinacionGrados: number } {
    return {
      giro: this.giro,
      inclinacion: this.inclinacion,
      giroGrados: this.giro / GRAD,
      inclinacionGrados: this.inclinacion / GRAD,
    };
  }
}
