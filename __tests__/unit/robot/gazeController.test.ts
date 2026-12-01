import { Object3D, Quaternion } from 'three';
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

describe('GazeController', () => {
  it('respeta los límites de cabeza y de ojos aunque el objetivo se pase', () => {
    const g = new GazeController();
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
    const g = new GazeController();
    g.setTarget(Number.NaN, 0);
    expect(g.cursorActivo()).toBe(false);
  });

  it('los ojos llegan antes que la cabeza', () => {
    const g = new GazeController();
    g.setTarget(1, 0);
    correr(g, 0.1);
    const ojos = g.eyeWeights().derecha / L.ojos;
    const cabeza = g.estado().giroGrados / L.cabeza_giro;
    expect(SUAVIZADO_OJOS).toBeGreaterThan(SUAVIZADO_CABEZA);
    expect(ojos).toBeGreaterThan(cabeza);
  });

  it('vuelve a 0 tras 4 s sin movimiento del cursor', () => {
    const g = new GazeController();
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
    const g = new GazeController();
    g.setTarget(1, 0);
    correr(g, 1);
    g.clearTarget();
    expect(g.cursorActivo()).toBe(false);
    correr(g, 3);
    expect(Math.abs(g.estado().giroGrados)).toBeLessThan(0.1);
  });

  it('la mirada de reposo mueve la cabeza sin contar como cursor', () => {
    const g = new GazeController();
    g.setReposo(0.5, 0);
    correr(g, 2);
    expect(g.cursorActivo()).toBe(false);
    expect(g.estado().giroGrados).toBeGreaterThan(10);
    g.clearReposo();
    correr(g, 3);
    expect(Math.abs(g.estado().giroGrados)).toBeLessThan(0.1);
  });

  it('deshabilitado limpia el objetivo', () => {
    const g = new GazeController();
    g.setTarget(1, 0);
    g.setEnabled(false);
    expect(g.cursorActivo()).toBe(false);
    g.setTarget(1, 0);
    expect(g.cursorActivo()).toBe(false);
  });

  it('no acumula giro en 100 fotogramas con el frameLoop restaurando la cabeza', () => {
    const g = new GazeController();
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
});
