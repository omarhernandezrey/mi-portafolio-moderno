import { Resorte, fbm, ruido1D } from '@/lib/robot/resorte';

function correr(r: Resorte, objetivo: number, seg: number, dt = 1 / 60): number {
  let max = r.valor;
  for (let t = 0; t < seg; t += dt) {
    r.update(dt, objetivo);
    max = Math.max(max, r.valor);
  }
  return max;
}

describe('Resorte', () => {
  it('converge al objetivo', () => {
    const r = new Resorte({ f: 2, zeta: 0.7 });
    correr(r, 1, 4);
    expect(r.valor).toBeCloseTo(1, 3);
    expect(Math.abs(r.velocidad)).toBeLessThan(1e-3);
  });

  it('con zeta < 1 se pasa del objetivo', () => {
    const r = new Resorte({ f: 2, zeta: 0.35 });
    expect(correr(r, 1, 3)).toBeGreaterThan(1.1);
  });

  it('con zeta >= 1 no se pasa', () => {
    for (const zeta of [1, 1.5, 3]) {
      const r = new Resorte({ f: 2, zeta });
      expect(correr(r, 1, 4)).toBeLessThanOrEqual(1 + 1e-6);
    }
  });

  it('es estable con dt = 0.1 y frecuencias altas', () => {
    const r = new Resorte({ f: 6, zeta: 0.3 });
    correr(r, 1, 5, 0.1);
    expect(Number.isFinite(r.valor)).toBe(true);
    expect(Math.abs(r.valor - 1)).toBeLessThan(1e-2);
  });

  it('reset fija el valor y anula la velocidad', () => {
    const r = new Resorte({ f: 2, zeta: 0.5 });
    correr(r, 1, 0.2);
    r.reset(0.4);
    expect(r.valor).toBe(0.4);
    expect(r.velocidad).toBe(0);
    r.update(1 / 60, 0.4);
    expect(r.valor).toBeCloseTo(0.4, 6);
  });

  it('ignora dt y objetivos no finitos', () => {
    const r = new Resorte({ f: 2, zeta: 0.5 });
    r.update(Number.NaN, 1);
    r.update(1 / 60, Number.NaN);
    expect(Number.isFinite(r.valor)).toBe(true);
  });

  it('con r > 1 reacciona antes que con r = 0', () => {
    const a = new Resorte({ f: 2, zeta: 1, r: 0 });
    const b = new Resorte({ f: 2, zeta: 1, r: 2 });
    correr(a, 1, 0.1);
    correr(b, 1, 0.1);
    expect(b.valor).toBeGreaterThan(a.valor);
  });
});

describe('ruido', () => {
  it('ruido1D está acotado en -1..1', () => {
    for (let t = -20; t < 200; t += 0.037) {
      const v = ruido1D(t, 7);
      expect(v).toBeGreaterThanOrEqual(-1);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it('ruido1D es continuo y determinista', () => {
    for (let t = 0; t < 50; t += 0.01) {
      expect(Math.abs(ruido1D(t + 0.01, 3) - ruido1D(t, 3))).toBeLessThan(0.1);
      expect(ruido1D(t, 3)).toBe(ruido1D(t, 3));
    }
    expect(ruido1D(0.5, 1)).not.toBe(ruido1D(0.5, 2));
  });

  it('fbm está acotado, es determinista y continuo', () => {
    for (let t = 0; t < 100; t += 0.013) {
      const v = fbm(t, 5);
      expect(Math.abs(v)).toBeLessThanOrEqual(1);
      expect(fbm(t, 5)).toBe(v);
      expect(Math.abs(fbm(t + 0.013, 5) - v)).toBeLessThan(0.2);
    }
  });
});
