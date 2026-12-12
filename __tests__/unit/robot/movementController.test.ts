import {
  DECAIMIENTO_S,
  ENFRIAMIENTO_BRUSCO_S,
  MovementController,
  UMBRAL_BRUSCO,
  VELOCIDAD_PESO_MAX,
} from '@/lib/robot/movementController';

function crear(onBrusco?: () => void) {
  const pesos: Record<string, number> = {};
  const mc = new MovementController({
    ctrl: { setMoveWeight: (n: string, w: number) => void (pesos[n] = w) },
    onBrusco,
  });
  const correr = (seg: number) => {
    for (let t = 0; t < seg - 1e-9; t += 1 / 60) mc.tick(1 / 60);
  };
  return { mc, pesos, correr };
}

describe('MovementController', () => {
  it('el peso es proporcional a la velocidad', () => {
    const { mc, correr } = crear();
    mc.setVelocidad(VELOCIDAD_PESO_MAX / 2);
    correr(1);
    expect(mc.pesos().abajo).toBeCloseTo(0.5, 1);
    expect(mc.pesos().arriba).toBe(0);
  });

  it('hacia arriba usa Mover_Arriba y deja Mover_Abajo a 0', () => {
    const { mc, pesos, correr } = crear();
    mc.setVelocidad(-VELOCIDAD_PESO_MAX / 2);
    correr(1);
    expect(pesos.Mover_Arriba).toBeCloseTo(0.5, 1);
    expect(pesos.Mover_Abajo ?? 0).toBe(0);
  });

  it('tope en 1', () => {
    const { mc, correr } = crear();
    mc.setVelocidad(VELOCIDAD_PESO_MAX * 10);
    correr(1);
    expect(mc.pesos().abajo).toBeLessThanOrEqual(1);
    expect(mc.pesos().abajo).toBeCloseTo(1, 3);
  });

  it('decae a 0 en unos 0.4 s al parar', () => {
    const { mc, correr } = crear();
    mc.setVelocidad(VELOCIDAD_PESO_MAX);
    correr(1);
    mc.setVelocidad(0);
    correr(DECAIMIENTO_S / 2);
    // curva ease-out (cuadrática): a mitad de tiempo queda ~25 %, no el 50 % de una rampa lineal
    expect(mc.pesos().abajo).toBeGreaterThan(0.15);
    expect(mc.pesos().abajo).toBeLessThan(0.4);
    correr(DECAIMIENTO_S / 2 + 0.05);
    expect(mc.pesos().abajo).toBe(0);
  });

  it('la caída es una curva suave: rápida al principio y sin escalones', () => {
    const { mc, correr } = crear();
    mc.setVelocidad(VELOCIDAD_PESO_MAX);
    correr(1);
    mc.setVelocidad(0);
    const serie: number[] = [];
    for (let i = 0; i < 30; i++) {
      correr(1 / 60);
      serie.push(mc.pesos().abajo);
    }
    const saltos = serie.slice(1).map((v, i) => serie[i] - v);
    expect(Math.min(...saltos)).toBeGreaterThanOrEqual(0); // monótona
    expect(saltos[0]).toBeGreaterThan(saltos[10]); // frena según baja (no lineal)
  });

  it('avisa de scroll brusco una vez y respeta el enfriamiento', () => {
    const onBrusco = jest.fn();
    const { mc, correr } = crear(onBrusco);
    mc.setVelocidad(UMBRAL_BRUSCO * 1.5);
    correr(0.5);
    expect(onBrusco).toHaveBeenCalledTimes(1);
    correr(ENFRIAMIENTO_BRUSCO_S - 1);
    expect(onBrusco).toHaveBeenCalledTimes(1);
    correr(1.5);
    expect(onBrusco).toHaveBeenCalledTimes(2);
  });

  it('no avisa por debajo del umbral ni si está deshabilitado', () => {
    const onBrusco = jest.fn();
    const { mc, correr } = crear(onBrusco);
    mc.setVelocidad(UMBRAL_BRUSCO * 0.5);
    correr(1);
    mc.setEnabled(false);
    mc.setVelocidad(UMBRAL_BRUSCO * 2);
    correr(1);
    expect(onBrusco).not.toHaveBeenCalled();
    expect(mc.pesos().abajo).toBe(0);
  });
});
