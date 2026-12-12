/**
 * Inercia secundaria: retoques tras el mixer sobre `antena`, `cuerpo` y `raiz` que dan peso al robot.
 *  - `antena`: resorte que rebota (2.2 Hz, ζ 0.35); su objetivo es opuesto a la velocidad angular de
 *    la cabeza y al cuerpo (como en los clips `Mover_*`: la antena queda atrás, signo contrario). Límite ±18°.
 *  - `cuerpo`: respiración (0.6° a 0.28 Hz) + ruido fbm muy leve (≤ 0.4°) y una inclinación por
 *    ACELERACIÓN de vuelo con resorte ζ 0.55 (se pasa y asienta al frenar). Límite ±8°. Los clips
 *    `Mover_*` ya inclinan según la velocidad: esto solo suma la aceleración.
 *  - `raiz`: aplastar/estirar por aceleración vertical, |s| ≤ 0.04 con volumen casi constante.
 * Con `activo = false` (chat abierto o movimiento reducido) todo va a 0 con suavidad: la tablet
 * proyectada queda quieta. Nunca toca `brazo_R` ni `codo_R`. `frameLoop` restaura estos huesos
 * cada fotograma; nada se acumula. Sin asignaciones por fotograma.
 */
import { Euler, Quaternion, type Object3D } from 'three';
import { clamp, suavizar } from './mathUtil';
import { Resorte, fbm } from './resorte';

const GRAD = Math.PI / 180;

export const ANTENA_F = 2.2;
export const ANTENA_ZETA = 0.35;
export const ANTENA_LIMITE = 18 * GRAD;
export const CUERPO_F = 1.8;
export const CUERPO_ZETA = 0.55;
export const CUERPO_LIMITE = 8 * GRAD;
export const RESPIRACION_AMP = 0.6 * GRAD;
export const RESPIRACION_HZ = 0.28;
export const RUIDO_AMP = 0.4 * GRAD;
export const SQUASH_MAX = 0.04;
/** Aceleración de vuelo (px/s²) que equivale a 1 en los objetivos (un vuelo largo llega a ~3e4). */
export const ACELERACION_REF = 12000;
/** Suavizado de la aceleración derivada (1/s): la diferencia de velocidades es ruidosa. */
const SUAVIZADO_ACELERACION = 14;
/** Rapidez con la que el secundario entra (1/s). */
const SUAVIZADO_GANANCIA = 6;
/** Al desactivarse (chat abierto o movimiento reducido) sale casi de golpe: la tablet no se mueve. */
const SUAVIZADO_SALIDA = 40;
/** Un fotograma más largo que esto (pausa, frameloop 'never') no deriva aceleración. */
const DT_MAX_ACELERACION = 0.05;
/** Rad de antena por rad/s de cabeza y por unidad de aceleración normalizada. */
const ANTENA_POR_VELOCIDAD = 0.12;
const ANTENA_POR_ACELERACION = 0.25;
const CUERPO_POR_ACELERACION = CUERPO_LIMITE;
const SQUASH_SUAVIZADO = 16;

export interface HuesosSecundario {
  antena: Object3D;
  cuerpo: Object3D;
  raiz: Object3D;
}

export interface VelocidadCabeza {
  giro: number;
  inclinacion: number;
}

export class Secundario {
  private vx = 0;
  private vy = 0;
  private vxPrev = 0;
  private vyPrev = 0;
  private ax = 0;
  private ay = 0;
  private t = 0;
  private ganancia = 0;
  private squash = 0;
  private readonly antenaZ = new Resorte({ f: ANTENA_F, zeta: ANTENA_ZETA });
  private readonly antenaX = new Resorte({ f: ANTENA_F, zeta: ANTENA_ZETA });
  private readonly cuerpoZ = new Resorte({ f: CUERPO_F, zeta: CUERPO_ZETA });
  private readonly cuerpoX = new Resorte({ f: CUERPO_F, zeta: CUERPO_ZETA });
  private readonly euler = new Euler(0, 0, 0, 'XYZ');
  private readonly q = new Quaternion();
  // Última pose calculada (rad / escala), para `aplicar` y para los tests.
  private aAntenaX = 0;
  private aAntenaZ = 0;
  private aCuerpoX = 0;
  private aCuerpoZ = 0;

  constructor(
    private readonly huesos: HuesosSecundario,
    private readonly velocidadCabeza: () => VelocidadCabeza,
    private readonly semilla = 11,
  ) {}

  /** Velocidad de vuelo en px/s (+x derecha, +y abajo). La aceleración se deriva dentro. */
  setVuelo(vx: number, vy: number): void {
    this.vx = Number.isFinite(vx) ? vx : 0;
    this.vy = Number.isFinite(vy) ? vy : 0;
  }

  /** Avanza la física. `activo` = false lleva todo a 0 con suavidad. */
  tick(dt: number, activo: boolean): void {
    if (!(dt > 0)) return;
    this.t += dt;
    this.ganancia = suavizar(this.ganancia, activo ? 1 : 0, activo ? SUAVIZADO_GANANCIA : SUAVIZADO_SALIDA, dt);
    if (this.ganancia < 1e-3 && !activo) this.ganancia = 0;

    if (!activo || dt > DT_MAX_ACELERACION) {
      // Sin derivar: un corte de vuelo o una vuelta de pausa darían un pico de aceleración falso.
      this.vxPrev = this.vx;
      this.vyPrev = this.vy;
      if (!activo) {
        this.ax = 0;
        this.ay = 0;
        this.squash = 0;
        this.cuerpoZ.reset(0);
        this.cuerpoX.reset(0);
      }
    } else {
      // Aceleración derivada y suavizada, normalizada a -1..1.
      this.ax = suavizar(this.ax, (this.vx - this.vxPrev) / dt, SUAVIZADO_ACELERACION, dt);
      this.ay = suavizar(this.ay, (this.vy - this.vyPrev) / dt, SUAVIZADO_ACELERACION, dt);
      this.vxPrev = this.vx;
      this.vyPrev = this.vy;
    }
    const axN = clamp(this.ax / ACELERACION_REF, -1, 1);
    const ayN = clamp(this.ay / ACELERACION_REF, -1, 1);

    const cab = this.velocidadCabeza();
    this.aAntenaZ = clamp(
      this.antenaZ.update(dt, clamp(-cab.giro * ANTENA_POR_VELOCIDAD + axN * ANTENA_POR_ACELERACION, -ANTENA_LIMITE, ANTENA_LIMITE)),
      -ANTENA_LIMITE,
      ANTENA_LIMITE,
    );
    this.aAntenaX = clamp(
      this.antenaX.update(dt, clamp(-cab.inclinacion * ANTENA_POR_VELOCIDAD - ayN * ANTENA_POR_ACELERACION, -ANTENA_LIMITE, ANTENA_LIMITE)),
      -ANTENA_LIMITE,
      ANTENA_LIMITE,
    );

    // Cuerpo: respiración + ruido (siempre vivos) + inclinación por aceleración (resorte).
    const respira = Math.sin(this.t * Math.PI * 2 * RESPIRACION_HZ) * RESPIRACION_AMP;
    const ruidoX = fbm(this.t * 0.35, this.semilla) * RUIDO_AMP;
    const ruidoZ = fbm(this.t * 0.3, this.semilla + 53) * RUIDO_AMP;
    const inclZ = this.cuerpoZ.update(dt, -axN * CUERPO_POR_ACELERACION);
    const inclX = this.cuerpoX.update(dt, ayN * CUERPO_POR_ACELERACION);
    this.aCuerpoZ = clamp(inclZ, -CUERPO_LIMITE, CUERPO_LIMITE) + ruidoZ;
    this.aCuerpoX = clamp(inclX, -CUERPO_LIMITE, CUERPO_LIMITE) + respira + ruidoX;

    // Raíz: estirar al subir (ay < 0 = hacia arriba) y aplastar al bajar o frenar el ascenso.
    this.squash = suavizar(this.squash, clamp(-ayN * SQUASH_MAX, -SQUASH_MAX, SQUASH_MAX), SQUASH_SUAVIZADO, dt);
  }

  /** Multiplica las poses (ya con lo que dejó el mixer). Con ganancia 0 no toca nada. */
  aplicar(): void {
    const g = this.ganancia;
    if (g === 0) return;
    const { antena, cuerpo, raiz } = this.huesos;
    this.euler.set(this.aAntenaX * g, 0, this.aAntenaZ * g, 'XYZ');
    antena.quaternion.multiply(this.q.setFromEuler(this.euler));
    this.euler.set(this.aCuerpoX * g, 0, this.aCuerpoZ * g, 'XYZ');
    cuerpo.quaternion.multiply(this.q.setFromEuler(this.euler));
    const s = clamp(this.squash * g, -SQUASH_MAX, SQUASH_MAX);
    raiz.scale.x *= 1 - s / 2;
    raiz.scale.y *= 1 + s;
    raiz.scale.z *= 1 - s / 2;
  }

  /** Para el lab y los tests (rad / escala, ya con la ganancia). */
  estado(): { antenaX: number; antenaZ: number; cuerpoX: number; cuerpoZ: number; squash: number; ganancia: number } {
    const g = this.ganancia;
    return {
      antenaX: this.aAntenaX * g,
      antenaZ: this.aAntenaZ * g,
      cuerpoX: this.aCuerpoX * g,
      cuerpoZ: this.aCuerpoZ * g,
      squash: this.squash * g,
      ganancia: g,
    };
  }
}
