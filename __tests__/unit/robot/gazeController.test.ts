import { Euler, Object3D, Quaternion } from 'three';
import { createFrameLoop } from '@/lib/robot/frameLoop';
import {
  GazeController,
  SIN_CURSOR_S,
  SUAVIZADO_CABEZA,
  SUAVIZADO_OJOS,
  normalizarCursor,
} from '@/lib/robot/gazeController';
import { contrato } from '@/lib/robot/contract';

const L = contrato.limites;
const GRAD = 180 / Math.PI;

function correr(g: GazeController, seg: number, dt = 1 / 60) {
  for (let t = 0; t < seg; t += dt) g.tick(dt);
}

/** Modo reducido: el seguimiento exponencial simple de siempre (sin micro-sacadas ni resorte). */
function simple(): GazeController {
  const g = new GazeController();
  g.setReducido(true);
  return g;
}

/** Modo vivo con azar determinista. */
function vivo(rng: () => number = () => 0.5, onSacada?: (a: number) => void): GazeController {
  return new GazeController(undefined, { rng, onSacada });
}

function secuencia(...v: number[]): () => number {
  let i = 0;
  return () => v[i++ % v.length];
}

describe('GazeController', () => {
  it('respeta los límites de cabeza y de ojos aunque el objetivo se pase', () => {
    const g = simple();
    g.setTarget(5, -5);
    correr(g, 3);
    const e = g.estado();
    expect(e.giroGrados).toBeLessThanOrEqual(L.cabeza_giro + 1e-6);
    expect(e.giroGrados).toBeCloseTo(L.cabeza_giro, 1);
    expect(e.inclinacionGrados).toBeCloseTo(-L.cabeza_inclinacion, 1);
    const o = g.eyeWeights();
    expect(o.derecha).toBeLessThanOrEqual(L.ojos + 1e-9);
    expect(o.arriba).toBeLessThanOrEqual(L.ojos + 1e-9);
    expect(o.izquierda).toBe(0);
    expect(o.abajo).toBe(0);
  });

  it('ignora objetivos no finitos', () => {
    const g = simple();
    g.setTarget(Number.NaN, 0);
    expect(g.cursorActivo()).toBe(false);
  });

  it('los ojos llegan antes que la cabeza', () => {
    const g = simple();
    g.setTarget(1, 0);
    correr(g, 0.1);
    const ojos = g.eyeWeights().derecha / L.ojos;
    const cabeza = g.estado().giroGrados / L.cabeza_giro;
    expect(SUAVIZADO_OJOS).toBeGreaterThan(SUAVIZADO_CABEZA);
    expect(ojos).toBeGreaterThan(cabeza);
  });

  it('vuelve a 0 tras 4 s sin movimiento del cursor', () => {
    const g = simple();
    g.setTarget(1, 1);
    correr(g, 1);
    expect(g.cursorActivo()).toBe(true);
    correr(g, SIN_CURSOR_S + 0.5);
    expect(g.cursorActivo()).toBe(false);
    correr(g, 3);
    expect(Math.abs(g.estado().giroGrados)).toBeLessThan(0.1);
    expect(g.eyeWeights().derecha).toBeLessThan(0.01);
  });

  it('en táctil (clearTarget) vuelve a 0 y no hay cursor', () => {
    const g = simple();
    g.setTarget(1, 0);
    correr(g, 1);
    g.clearTarget();
    expect(g.cursorActivo()).toBe(false);
    correr(g, 3);
    expect(Math.abs(g.estado().giroGrados)).toBeLessThan(0.1);
  });

  it('la mirada de reposo mueve la cabeza sin contar como cursor', () => {
    const g = simple();
    g.setReposo(0.5, 0);
    correr(g, 2);
    expect(g.cursorActivo()).toBe(false);
    expect(g.estado().giroGrados).toBeGreaterThan(10);
    g.clearReposo();
    correr(g, 3);
    expect(Math.abs(g.estado().giroGrados)).toBeLessThan(0.1);
  });

  it('deshabilitado limpia el objetivo', () => {
    const g = simple();
    g.setTarget(1, 0);
    g.setEnabled(false);
    expect(g.cursorActivo()).toBe(false);
    g.setTarget(1, 0);
    expect(g.cursorActivo()).toBe(false);
  });

  it('no acumula giro en 100 fotogramas con el frameLoop restaurando la cabeza', () => {
    const g = simple();
    const cabeza = new Object3D();
    const propulsor = new Object3D();
    const base = new Quaternion().copy(cabeza.quaternion);
    const loop = createFrameLoop({
      controller: { update: () => undefined },
      cabeza,
      propulsores: [propulsor],
      onMorphs: (dt) => g.tick(dt),
      onRetoques: () => g.applyHead(cabeza),
    });
    g.setTarget(1, 0);
    for (let i = 0; i < 400; i++) loop.step(1 / 60); // converge
    const ref = new Quaternion().copy(cabeza.quaternion);
    for (let i = 0; i < 100; i++) loop.step(1 / 60);
    expect(cabeza.quaternion.angleTo(ref)).toBeLessThan(1e-6);
    // el ángulo total es el límite, no 100 veces el límite
    expect(cabeza.quaternion.angleTo(base) * GRAD).toBeLessThanOrEqual(L.cabeza_giro + 0.5);
  });
});

describe('GazeController (actuación)', () => {
  it('respeta los límites aunque el resorte se pase', () => {
    const g = vivo();
    g.setTarget(5, -5);
    let max = 0;
    for (let i = 0; i < 300; i++) {
      g.tick(1 / 60);
      max = Math.max(max, Math.abs(g.estado().giroGrados));
    }
    expect(max).toBeLessThanOrEqual(L.cabeza_giro + 1e-6);
  });

  it('la cabeza se pasa un poco con un objetivo intermedio y los ojos llegan antes', () => {
    const g = vivo();
    g.setTarget(0.5, 0);
    let max = 0;
    for (let i = 0; i < 240; i++) {
      g.tick(1 / 60);
      max = Math.max(max, g.estado().giroGrados);
    }
    expect(max).toBeGreaterThan(0.5 * L.cabeza_giro);
    expect(g.estado().giroGrados).toBeCloseTo(0.5 * L.cabeza_giro, 0);
    const h = vivo();
    h.setTarget(0.5, 0);
    correr(h, 0.12);
    expect(h.eyeWeights().derecha / L.ojos).toBeGreaterThan(0.45);
    expect(h.estado().giroGrados / L.cabeza_giro).toBeLessThan(0.3);
  });

  it('los ojos hacen una sacada en ~60 ms hacia la fijación', () => {
    const g = vivo();
    g.setTarget(0.6, 0);
    correr(g, 0.1);
    expect(g.eyeWeights().derecha / L.ojos).toBeGreaterThan(0.55);
  });

  it('ignora objetivos que se mueven menos que el umbral (la fijación se mantiene)', () => {
    const g = vivo(() => 0.5);
    g.setTarget(0.5, 0);
    correr(g, 0.3);
    const antes = g.eyeWeights().derecha;
    g.setTarget(0.55, 0);
    correr(g, 0.2);
    expect(g.eyeWeights().derecha).toBeCloseTo(antes, 4);
  });

  it('hace micro-sacadas alrededor de la fijación (±0.03–0.05) y de forma determinista', () => {
    // rng: primer valor fija el temporizador; luego ángulo 0 y magnitud 0.04.
    const g = vivo(secuencia(0, 0, 0.5, 0, 0.5));
    g.setTarget(0.6, 0);
    correr(g, 0.3);
    const base = g.eyeWeights().derecha / L.ojos;
    correr(g, 1.6);
    const despues = g.eyeWeights().derecha / L.ojos;
    expect(Math.abs(despues - base)).toBeGreaterThan(0.025);
    expect(Math.abs(despues - base)).toBeLessThan(0.055);
    const h = vivo(secuencia(0, 0, 0.5, 0, 0.5));
    h.setTarget(0.6, 0);
    correr(h, 1.9);
    expect(h.eyeWeights().derecha).toBeCloseTo(g.eyeWeights().derecha, 9);
  });

  it('notifica solo las sacadas grandes (> 0.5)', () => {
    const cb = jest.fn();
    const g = vivo(() => 0.5, cb);
    g.setTarget(0.3, 0);
    correr(g, 0.2);
    expect(cb).not.toHaveBeenCalled();
    g.setTarget(-0.9, 0);
    correr(g, 0.1);
    expect(cb).toHaveBeenCalledTimes(1);
    expect(cb.mock.calls[0][0]).toBeCloseTo(1.2, 5);
  });

  it('ladea la cabeza ~-0.12 x el giro y no en modo reducido', () => {
    const g = vivo();
    g.setTarget(1, 0);
    correr(g, 3);
    const c = new Object3D();
    g.applyHead(c);
    const e = new Euler().setFromQuaternion(c.quaternion, 'YXZ');
    expect(e.z).toBeCloseTo(g.estado().giro * -0.12, 3);
    const r = simple();
    r.setTarget(1, 0);
    correr(r, 3);
    const c2 = new Object3D();
    r.applyHead(c2);
    expect(new Euler().setFromQuaternion(c2.quaternion, 'YXZ').z).toBeCloseTo(0, 6);
  });

  it('modo reducido: sin micro-sacadas ni sobrepaso', () => {
    const g = new GazeController(undefined, { rng: () => 0.9 });
    g.setReducido(true);
    g.setTarget(0.5, 0);
    let max = 0;
    for (let i = 0; i < 180; i++) {
      g.tick(1 / 60);
      max = Math.max(max, g.estado().giroGrados);
    }
    expect(max).toBeLessThanOrEqual(0.5 * L.cabeza_giro + 1e-6);
    expect(g.eyeWeights().derecha).toBeCloseTo(0.5 * L.ojos, 6);
  });

  it('no acumula giro con el frameLoop restaurando la cabeza (modo vivo)', () => {
    const g = vivo();
    const cabeza = new Object3D();
    const loop = createFrameLoop({
      controller: { update: () => undefined },
      cabeza,
      propulsores: [new Object3D()],
      onMorphs: (dt) => g.tick(dt),
      onRetoques: () => g.applyHead(cabeza),
    });
    g.setTarget(1, 0);
    for (let i = 0; i < 400; i++) loop.step(1 / 60);
    const ref = new Quaternion().copy(cabeza.quaternion);
    for (let i = 0; i < 100; i++) loop.step(1 / 60);
    expect(cabeza.quaternion.angleTo(ref)).toBeLessThan(1e-3);
  });
});

describe('normalizarCursor', () => {
  const vp = { ancho: 1000, alto: 800 };
  it('el centro del robot es 0 y los bordes lejanos son ±1', () => {
    const c = { x: 250, y: 400 };
    expect(normalizarCursor(250, 400, c, vp)).toEqual({ x: 0, y: 0 });
    expect(normalizarCursor(1000, 800, c, vp).x).toBe(1);
    expect(normalizarCursor(0, 0, c, vp).y).toBeLessThanOrEqual(0);
  });
  it('recorta a -1..1', () => {
    expect(normalizarCursor(5000, -5000, { x: 500, y: 400 }, vp)).toEqual({ x: 1, y: -1 });
  });

  it('velocidadAngular reutiliza el mismo objeto (sin asignaciones por fotograma)', () => {
    const g = new GazeController();
    expect(g.velocidadAngular()).toBe(g.velocidadAngular());
  });
});
