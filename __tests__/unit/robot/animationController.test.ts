import {
  AnimationController,
  FUNDIDO_BASE_MAX,
  FUNDIDO_BASE_MIN,
  fundidoDeBase,
} from '@/lib/robot/animationController';
import { prepararClips } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { createFrameLoop } from '@/lib/robot/frameLoop';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

function crear(eventos = {}) {
  const { root, huesos } = crearRaiz();
  const preparados = prepararClips(crearClipsSinteticos(), contrato, MORPHS);
  const ctrl = new AnimationController(root, preparados, contrato, eventos);
  return { ctrl, root, huesos };
}

/** Avanza `segundos` en pasos de `paso`. */
function avanzar(ctrl: AnimationController, segundos: number, paso = 0.1) {
  for (let t = 0; t < segundos - 1e-9; t += paso) ctrl.update(paso);
}

const bases = (c: AnimationController) => c.snapshot().acciones.filter((a) => a.capa === 'base');
const pesoDe = (c: AnimationController, clip: string) => c.snapshot().acciones.find((a) => a.clip === clip)?.peso;

describe('AnimationController', () => {
  it('playBase rechaza clips aditivos y de cara', () => {
    const { ctrl } = crear();
    expect(() => ctrl.playBase('Gesto_Feliz')).toThrow(/aditivo/);
    expect(() => ctrl.playBase('Mover_Arriba')).toThrow(/base/);
    expect(() => ctrl.playBase('Parpadeo')).toThrow(/base/);
    expect(ctrl.baseActiva).toBeNull();
    ctrl.dispose();
  });

  it('una_vez encadena `siguiente` tras pasar su duración (+1 paso) y emite onBaseFinished', () => {
    const terminados: string[] = [];
    const { ctrl } = crear({ onBaseFinished: (c: string) => terminados.push(c) });
    ctrl.playBase('Tablet_Sacar', 0);
    avanzar(ctrl, 2.3);
    expect(ctrl.baseActiva).toBe('Tablet_Sacar');
    avanzar(ctrl, 0.4); // cruza los 2.5 s
    ctrl.update(0.1);
    expect(terminados).toEqual(['Tablet_Sacar']);
    expect(ctrl.baseActiva).toBe('Tablet_Sostener');
    expect(bases(ctrl).map((a) => a.clip)).toEqual(['Tablet_Sostener']);
    ctrl.dispose();
  });

  it('una base sin `siguiente` se queda en su último fotograma', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Retirar', 0); // siguiente existe: Tablet_Sostener
    ctrl.playBase('Tablet_Presentar', 0);
    avanzar(ctrl, 1.7);
    expect(ctrl.baseActiva).toBe('Tablet_Conversar');
    ctrl.dispose();
  });

  it('con base de dos manos usa @sinBrazo, y vuelve a la normal al salir', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Conversar', 0);
    expect(ctrl.manoOcupada).toBe(true);
    ctrl.hold('Gesto_Pensar');
    ctrl.fire('Gesto_Feliz');
    ctrl.update(0.05);
    let acc = ctrl.snapshot().acciones;
    expect(acc.find((a) => a.clip === 'Gesto_Pensar')?.sinBrazo).toBe(true);
    expect(acc.find((a) => a.clip === 'Gesto_Feliz')?.sinBrazo).toBe(true);

    ctrl.playBase('Reposo_Flotar', 0); // cambia de base con aditivos activos
    ctrl.update(0.05);
    acc = ctrl.snapshot().acciones;
    expect(ctrl.manoOcupada).toBe(false);
    expect(acc.filter((a) => a.clip === 'Gesto_Pensar')).toHaveLength(1);
    expect(acc.find((a) => a.clip === 'Gesto_Pensar')?.sinBrazo).toBe(false);

    ctrl.playBase('Tablet_Presentar', 0);
    ctrl.update(0.05);
    expect(ctrl.snapshot().acciones.find((a) => a.clip === 'Gesto_Pensar')?.sinBrazo).toBe(true);
    ctrl.dispose();
  });

  it('con la tablet en una mano (Tablet_Sostener) también usa @sinBrazo: el brazo derecho la toca', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    expect(ctrl.manoOcupada).toBe(true);
    ctrl.hold('Gesto_Escuchar');
    ctrl.update(0.05);
    expect(ctrl.snapshot().acciones.find((a) => a.clip === 'Gesto_Escuchar')?.sinBrazo).toBe(true);
    ctrl.dispose();
  });

  it('con una base sin tablet usa la variante normal', () => {
    const { ctrl } = crear();
    ctrl.playBase('Reposo_Flotar', 0);
    ctrl.hold('Gesto_Escuchar');
    ctrl.update(0.05);
    expect(ctrl.snapshot().acciones.find((a) => a.clip === 'Gesto_Escuchar')?.sinBrazo).toBe(false);
    ctrl.dispose();
  });

  it('release lleva el peso a 0 tras el fundido', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    ctrl.hold('Gesto_Pensar', 0.8);
    ctrl.update(0.2); // pasa el fundido de entrada (0.15 s)
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeCloseTo(0.8, 2);
    ctrl.release('Gesto_Pensar', 0.3);
    ctrl.update(0.1);
    const p = pesoDe(ctrl, 'Gesto_Pensar')!;
    expect(p).toBeGreaterThan(0);
    expect(p).toBeLessThan(0.8);
    avanzar(ctrl, 0.4);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeUndefined();
    expect(ctrl.isActive('Gesto_Pensar')).toBe(false);
    ctrl.dispose();
  });

  it('los gestos entran en ~0.15 s (no de golpe) y salen por defecto en 0.4 s', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    ctrl.hold('Gesto_Pensar', 1);
    ctrl.update(0.075);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeCloseTo(0.5, 1);
    ctrl.update(0.1);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeCloseTo(1, 2);
    ctrl.release('Gesto_Pensar');
    ctrl.update(0.2);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeGreaterThan(0.3); // a media salida sigue presente
    ctrl.update(0.25);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeUndefined();
    ctrl.dispose();
  });

  it('el fundido de las bases sale de la duración del clip (0.2–0.45 s) salvo Tablet_*', () => {
    expect(fundidoDeBase('Tablet_Presentar', 1.5)).toBe(0.25);
    expect(fundidoDeBase('Tablet_Sostener', 9)).toBe(0.25);
    expect(fundidoDeBase('Saludo', 3)).toBeCloseTo(0.225, 5);
    expect(fundidoDeBase('Reposo_Flotar', 6)).toBeCloseTo(FUNDIDO_BASE_MAX, 6);
    expect(fundidoDeBase('Corto', 0.5)).toBe(FUNDIDO_BASE_MIN);
    const { ctrl } = crear();
    ctrl.playBase('Reposo_Flotar', 0);
    avanzar(ctrl, 0.1);
    ctrl.playBase('Saludo'); // fundido por defecto: 0.225 s
    ctrl.update(0.1);
    expect(bases(ctrl)).toHaveLength(2);
    avanzar(ctrl, 0.3);
    expect(bases(ctrl)).toHaveLength(1);
    ctrl.dispose();
  });

  it('release con fundido 0 corta al instante', () => {
    const { ctrl } = crear();
    ctrl.hold('Gesto_Pensar');
    ctrl.update(0.05);
    ctrl.release('Gesto_Pensar', 0);
    ctrl.update(0.01);
    expect(pesoDe(ctrl, 'Gesto_Pensar')).toBeUndefined();
    ctrl.dispose();
  });

  it('setMoveWeight sigue el peso, acota a 1 y con 0 retira; solo acepta Mover_*', () => {
    const { ctrl } = crear();
    ctrl.setMoveWeight('Mover_Abajo', 0.4);
    ctrl.update(0.05);
    expect(pesoDe(ctrl, 'Mover_Abajo')).toBeCloseTo(0.4, 2);
    ctrl.setMoveWeight('Mover_Abajo', 7);
    ctrl.update(0.05);
    expect(pesoDe(ctrl, 'Mover_Abajo')).toBe(1);
    ctrl.setMoveWeight('Mover_Abajo', 0);
    ctrl.update(0.05);
    expect(pesoDe(ctrl, 'Mover_Abajo')).toBeUndefined();
    expect(() => ctrl.setMoveWeight('Gesto_Pensar', 1)).toThrow();
    ctrl.dispose();
  });

  it('fire solo acepta disparos; hold solo mantener/bucle', () => {
    const { ctrl } = crear();
    expect(() => ctrl.fire('Gesto_Pensar')).toThrow(/tipo mantener/);
    expect(() => ctrl.hold('Gesto_Feliz')).toThrow(/tipo disparo/);
    expect(() => ctrl.fire('Tablet_Sostener')).toThrow(/aditivo/);
    ctrl.dispose();
  });

  it('un disparo se retira solo al terminar; Propulsion_Fin se queda y Propulsion_Inicio lo quita', () => {
    const { ctrl } = crear();
    ctrl.fire('Gesto_Feliz');
    ctrl.fire('Propulsion_Fin');
    avanzar(ctrl, 1.7);
    expect(ctrl.isActive('Gesto_Feliz')).toBe(false);
    expect(ctrl.isActive('Propulsion_Fin')).toBe(true);
    ctrl.fire('Propulsion_Inicio');
    expect(ctrl.isActive('Propulsion_Fin')).toBe(false);
    ctrl.dispose();
  });

  it('nunca quedan dos bases con peso fuera del fundido', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    ctrl.update(0.05);
    ctrl.playBase('Reposo_Flotar', 0.25);
    ctrl.update(0.1);
    expect(bases(ctrl)).toHaveLength(2); // dentro del fundido
    avanzar(ctrl, 0.4);
    expect(bases(ctrl).map((a) => a.clip)).toEqual(['Reposo_Flotar']);

    // un tercer cambio a mitad de fundido corta el fundido anterior
    ctrl.playBase('Saludo', 0.25);
    ctrl.update(0.05);
    ctrl.playBase('Tablet_Sostener', 0.25);
    ctrl.update(0.05);
    expect(bases(ctrl).length).toBeLessThanOrEqual(2);
    avanzar(ctrl, 0.4);
    expect(bases(ctrl).map((a) => a.clip)).toEqual(['Tablet_Sostener']);
    ctrl.dispose();
  });

  it('playFace / stopFace gobiernan los clips de cara', () => {
    const { ctrl } = crear();
    ctrl.playFace('Hablar_Boca');
    ctrl.update(0.05);
    expect(ctrl.isFaceRunning('Hablar_Boca')).toBe(true);
    ctrl.stopFace('Hablar_Boca');
    expect(ctrl.isFaceRunning('Hablar_Boca')).toBe(false);
    expect(() => ctrl.playFace('Gesto_Feliz')).toThrow(/cara/);
    ctrl.dispose();
  });

  it('snapshot informa base, tiempo y acciones', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    ctrl.update(0.5);
    const s = ctrl.snapshot();
    expect(s.base).toBe('Tablet_Sostener');
    expect(s.tiempo).toBeCloseTo(0.5, 5);
    expect(s.acciones[0]).toMatchObject({ clip: 'Tablet_Sostener', capa: 'base', sinBrazo: false });
    expect(s.acciones[0].tiempo).toBeCloseTo(0.5, 5);
    ctrl.dispose();
  });

  it('dispose libera y bloquea nuevas órdenes', () => {
    const { ctrl } = crear();
    ctrl.playBase('Tablet_Sostener', 0);
    ctrl.dispose();
    expect(() => ctrl.playBase('Saludo')).toThrow(/liberado/);
    expect(() => ctrl.update(0.1)).not.toThrow();
    ctrl.dispose(); // idempotente
  });
});

describe('frameLoop', () => {
  it('restaura los retoques de cabeza y propulsores antes del siguiente fotograma y devuelve el empuje', () => {
    const { ctrl, huesos } = crear();
    const loop = createFrameLoop({
      controller: ctrl,
      cabeza: huesos.cabeza,
      propulsores: contrato.propulsores.map((n) => huesos[n]),
    });
    ctrl.playBase('Tablet_Sostener', 0);
    loop.step(0.3);
    // Con dt = 0 la animación se queda quieta: el mixer no vuelve a escribir y el retoque se acumularía
    const reposo = huesos.cabeza.quaternion.clone();
    for (let i = 0; i < 5; i++) {
      huesos.cabeza.rotateY(0.3); // retoque en vivo tras el mixer
      huesos.propulsor_inferior.scale.multiplyScalar(2);
      loop.step(0);
      expect(huesos.cabeza.quaternion.angleTo(reposo)).toBeLessThan(1e-6);
    }
    const empuje = loop.step(0);
    expect(empuje).toBe(huesos.propulsor_inferior.scale.x);
    expect(empuje).toBeCloseTo(1 + 0.3 / 9, 5); // escala 1 -> 2 en 9 s, a 0.3 s
    ctrl.dispose();
  });

  it('llama al gancho de morphs antes del mixer y a los retoques después', () => {
    const { ctrl, huesos } = crear();
    const orden: string[] = [];
    const real = ctrl.update.bind(ctrl);
    ctrl.update = (dt: number) => {
      orden.push('mixer');
      real(dt);
    };
    const loop = createFrameLoop({
      controller: ctrl,
      cabeza: huesos.cabeza,
      propulsores: [huesos.propulsor_inferior],
      onMorphs: () => orden.push('morphs'),
      onRetoques: () => orden.push('retoques'),
    });
    loop.step(0.016);
    expect(orden).toEqual(['morphs', 'mixer', 'retoques']);
    ctrl.dispose();
  });

  it('releaseDisparos retira los disparos en vuelo y deja los hold', () => {
    const { ctrl } = crear();
    ctrl.fire('Gesto_Feliz');
    ctrl.hold('Gesto_Pensar');
    ctrl.releaseDisparos(0);
    expect(ctrl.isActive('Gesto_Feliz')).toBe(false);
    expect(ctrl.isActive('Gesto_Pensar')).toBe(true);
  });
});
