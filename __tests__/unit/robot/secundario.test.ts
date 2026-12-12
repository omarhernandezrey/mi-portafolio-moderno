import { Object3D, Quaternion, Vector3 } from 'three';
import { createFrameLoop } from '@/lib/robot/frameLoop';
import {
  ANTENA_LIMITE,
  CUERPO_LIMITE,
  RESPIRACION_AMP,
  RUIDO_AMP,
  SQUASH_MAX,
  Secundario,
} from '@/lib/robot/secundario';

function crear(vel = { giro: 0, inclinacion: 0 }) {
  const huesos = { antena: new Object3D(), cuerpo: new Object3D(), raiz: new Object3D() };
  const cabeza = { vel };
  const sec = new Secundario(huesos, () => cabeza.vel);
  return { huesos, cabeza, sec };
}

/** Simula un vuelo: arranca, cruza y frena (px/s). */
function volar(sec: Secundario, fn: (t: number) => [number, number], seg: number, activo = true, dt = 1 / 60, out?: (s: ReturnType<Secundario['estado']>) => void) {
  for (let t = 0; t < seg; t += dt) {
    const [vx, vy] = fn(t);
    sec.setVuelo(vx, vy);
    sec.tick(dt, activo);
    out?.(sec.estado());
  }
}

describe('Secundario', () => {
  it('la respiración y el ruido del cuerpo son leves y acotados', () => {
    const { sec } = crear();
    let max = 0;
    volar(sec, () => [0, 0], 30, true, 1 / 60, (e) => {
      max = Math.max(max, Math.abs(e.cuerpoX));
      expect(Math.abs(e.cuerpoZ)).toBeLessThanOrEqual(RUIDO_AMP + 1e-9);
    });
    expect(max).toBeGreaterThan(RESPIRACION_AMP * 0.5);
    expect(max).toBeLessThanOrEqual(RESPIRACION_AMP + RUIDO_AMP + 1e-9);
  });

  it('el reposo no es metronómico: dos ventanas de 3.5 s no repiten la misma pose', () => {
    const { sec } = crear();
    const a: number[] = [];
    volar(sec, () => [0, 0], 3.57, true, 1 / 60, (e) => a.push(e.cuerpoZ));
    const b: number[] = [];
    volar(sec, () => [0, 0], 3.57, true, 1 / 60, (e) => b.push(e.cuerpoZ));
    expect(Math.abs(a[a.length - 1] - b[b.length - 1])).toBeGreaterThan(1e-6);
  });

  it('la antena rebota con la aceleración, en sentido opuesto, y respeta ±18°', () => {
    const { sec } = crear();
    let min = 0;
    let max = 0;
    // arranca hacia la derecha (aceleración +x) y frena
    volar(sec, (t) => [t < 0.3 ? 3000 * t * 4 : Math.max(0, 3600 - 12000 * (t - 0.3)), 0], 2, true, 1 / 60, (e) => {
      min = Math.min(min, e.antenaZ);
      max = Math.max(max, e.antenaZ);
    });
    expect(min).toBeLessThan(-0.02); // opuesta a la aceleración inicial
    expect(max).toBeGreaterThan(0.01); // rebota al otro lado al frenar
    expect(Math.max(-min, max)).toBeLessThanOrEqual(ANTENA_LIMITE + 1e-9);
  });

  it('la antena reacciona a la velocidad angular de la cabeza (opuesta)', () => {
    const { sec, cabeza } = crear({ giro: 4, inclinacion: 0 });
    volar(sec, () => [0, 0], 0.3);
    expect(sec.estado().antenaZ).toBeLessThan(-0.01);
    cabeza.vel = { giro: 0, inclinacion: 0 };
    volar(sec, () => [0, 0], 4);
    expect(Math.abs(sec.estado().antenaZ)).toBeLessThan(0.01);
  });

  it('el cuerpo se inclina por aceleración, se pasa al frenar y respeta ±8° (más el ruido)', () => {
    const { sec } = crear();
    const serie: number[] = [];
    volar(sec, (t) => [t < 0.4 ? 8000 * t : 0, 0], 2.5, true, 1 / 60, (e) => serie.push(e.cuerpoZ));
    const min = Math.min(...serie);
    const max = Math.max(...serie);
    expect(min).toBeLessThan(-RUIDO_AMP * 2);
    expect(max).toBeGreaterThan(RUIDO_AMP); // rebote al frenar
    expect(Math.max(-min, max)).toBeLessThanOrEqual(CUERPO_LIMITE + RUIDO_AMP + 1e-9);
  });

  it('la raíz se estira/aplasta |s| ≤ 0.04 conservando el volumen aproximado', () => {
    const { sec, huesos } = crear();
    let maxS = 0;
    for (let t = 0; t < 1.5; t += 1 / 60) {
      sec.setVuelo(0, t < 0.5 ? -9000 * t : 0); // sube y frena
      sec.tick(1 / 60, true);
      huesos.raiz.scale.set(1, 1, 1);
      sec.aplicar();
      const s = huesos.raiz.scale.y - 1;
      maxS = Math.max(maxS, Math.abs(s));
      expect(Math.abs(s)).toBeLessThanOrEqual(SQUASH_MAX + 1e-9);
      expect(huesos.raiz.scale.x).toBeCloseTo(1 - s / 2, 9);
      expect(huesos.raiz.scale.x * huesos.raiz.scale.y * huesos.raiz.scale.z).toBeCloseTo(1, 2);
    }
    expect(maxS).toBeGreaterThan(0.005);
  });

  it('con activo = false (chat abierto o reducido) todo va a 0 con suavidad y deja los huesos intactos', () => {
    const { sec, huesos } = crear({ giro: 3, inclinacion: 0 });
    volar(sec, (t) => [Math.sin(t * 5) * 3000, 0], 1.5);
    expect(Math.abs(sec.estado().antenaZ)).toBeGreaterThan(0.005);
    const previo = Math.abs(sec.estado().cuerpoX);
    volar(sec, () => [0, 0], 0.05, false);
    expect(Math.abs(sec.estado().cuerpoX)).toBeLessThan(previo + 1e-9); // baja, no salta
    volar(sec, () => [0, 0], 3, false);
    const e = sec.estado();
    expect(e.ganancia).toBe(0);
    const q0 = new Quaternion().copy(huesos.antena.quaternion);
    huesos.raiz.scale.set(1, 1, 1);
    sec.aplicar();
    expect(huesos.antena.quaternion.angleTo(q0)).toBe(0);
    expect(huesos.cuerpo.quaternion.angleTo(new Quaternion())).toBe(0);
    expect(huesos.raiz.scale.equals(new Vector3(1, 1, 1))).toBe(true);
  });

  it('ignora velocidades no finitas', () => {
    const { sec } = crear();
    sec.setVuelo(Number.NaN, Infinity);
    sec.tick(1 / 60, true);
    expect(Number.isFinite(sec.estado().antenaZ)).toBe(true);
  });

  it('NO acumula: con el frameLoop restaurando antena, cuerpo y raíz, la pose no deriva sin escrituras del mixer', () => {
    const { sec, huesos } = crear();
    const cabeza = new Object3D();
    let activo = true;
    const loop = createFrameLoop({
      controller: { update: () => undefined }, // el mixer no escribe nada
      cabeza,
      propulsores: [new Object3D()],
      retocados: { cuaterniones: [huesos.antena, huesos.cuerpo], escalas: [huesos.raiz] },
      onRetoques: (dt) => {
        sec.tick(dt, activo);
        sec.aplicar();
      },
    });
    const base = new Quaternion();
    for (let i = 0; i < 1200; i++) {
      sec.setVuelo(Math.sin(i / 20) * 2500, Math.cos(i / 31) * 2500);
      loop.step(1 / 60);
      // la pose siempre es base x retoque actual: acotada, nunca una suma de fotogramas
      expect(huesos.antena.quaternion.angleTo(base)).toBeLessThanOrEqual(ANTENA_LIMITE * Math.SQRT2 + 1e-6);
      expect(huesos.cuerpo.quaternion.angleTo(base)).toBeLessThanOrEqual((CUERPO_LIMITE + RUIDO_AMP + RESPIRACION_AMP) * Math.SQRT2 + 1e-6);
      expect(Math.abs(huesos.raiz.scale.y - 1)).toBeLessThanOrEqual(SQUASH_MAX + 1e-9);
    }
    // vuelo parado y secundario apagado: vuelve exactamente a la pose del mixer
    sec.setVuelo(0, 0);
    activo = false;
    for (let i = 0; i < 400; i++) {
      loop.step(1 / 60);
    }
    expect(huesos.antena.quaternion.angleTo(base)).toBeLessThan(1e-9);
    expect(huesos.raiz.scale.y).toBe(1);
  });

  describe('revisión', () => {
    const ACEL = (t: number): [number, number] => [Math.min(t, 0.4) * 4000, 0];

    it('signos: aceleración a la derecha = cuerpo Z negativo y antena Z positiva (opuestos, como en los clips)', () => {
      const { sec } = crear();
      let aZ = 0;
      let cZ = 0;
      volar(sec, ACEL, 0.5, true, 1 / 60, (s) => {
        if (Math.abs(s.antenaZ) > Math.abs(aZ)) aZ = s.antenaZ;
        if (Math.abs(s.cuerpoZ) > Math.abs(cZ)) cZ = s.cuerpoZ;
      });
      expect(aZ).toBeGreaterThan(0);
      expect(cZ).toBeLessThan(0);
    });

    it('signos: aceleración hacia abajo = cuerpo X positivo y antena X negativa', () => {
      const { sec } = crear();
      let aX = 0;
      let cX = 0;
      volar(sec, (t) => [0, Math.min(t, 0.4) * 4000], 0.5, true, 1 / 60, (s) => {
        if (Math.abs(s.antenaX) > Math.abs(aX)) aX = s.antenaX;
        if (s.cuerpoX > cX) cX = s.cuerpoX;
      });
      expect(aX).toBeLessThan(0);
      expect(cX).toBeGreaterThan(RESPIRACION_AMP + RUIDO_AMP);
    });

    it('con el chat abierto y el vuelo cortado de golpe, cuerpo y raíz quedan quietos (< 0.2°)', () => {
      const { sec } = crear();
      volar(sec, () => [900, 900], 1); // vuela activo a 900 px/s
      let max = 0;
      let squash = 0;
      for (let i = 0; i < 90; i++) {
        sec.setVuelo(0, 0); // aterriza
        sec.tick(1 / 60, false); // chat abierto
        if (i >= 8) {
          const s = sec.estado();
          max = Math.max(max, Math.abs(s.cuerpoX), Math.abs(s.cuerpoZ));
          squash = Math.max(squash, Math.abs(s.squash));
        }
      }
      expect(max).toBeLessThan(0.2 * (Math.PI / 180));
      expect(squash).toBeLessThan(1e-3);
      expect(sec.estado().ganancia).toBe(0);
    });

    it('al reactivarse tras desactivarse no hay tirón por aceleración acumulada', () => {
      const { sec } = crear();
      sec.setVuelo(900, 0);
      for (let i = 0; i < 30; i++) sec.tick(1 / 60, false);
      sec.setVuelo(0, 0);
      sec.tick(1 / 60, false); // el corte ocurre con el chat aún abierto
      let max = 0;
      for (let i = 0; i < 120; i++) {
        sec.tick(1 / 60, true);
        const s = sec.estado();
        max = Math.max(max, Math.abs(s.cuerpoZ), Math.abs(s.antenaZ));
      }
      expect(max).toBeLessThan(0.5 * (Math.PI / 180) + RUIDO_AMP);
    });

    it('un fotograma largo (vuelta de pausa) no deriva aceleración', () => {
      const { sec } = crear();
      sec.setVuelo(3000, 0);
      sec.tick(0.1, true); // dt > 0.05: toma la velocidad como previa
      let max = 0;
      for (let i = 0; i < 60; i++) {
        sec.tick(1 / 60, true);
        max = Math.max(max, Math.abs(sec.estado().cuerpoZ));
      }
      expect(max).toBeLessThan(RUIDO_AMP + 1e-3);
    });
  });
});
