import { Quaternion, Vector3 } from 'three';
import { createRobotRig } from '@/lib/robot/robotRig';
import { prepararClips } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

function crearRig(reducir?: boolean, conSecundarios = false) {
  const { root, cara, huesos } = crearRaiz();
  const preparados = prepararClips(crearClipsSinteticos(), contrato, MORPHS);
  const rig = createRobotRig({
    escena: root,
    preparados,
    cara,
    cabeza: huesos.cabeza,
    propulsores: [huesos.propulsor_inferior, huesos.propulsor_posterior],
    rng: () => 0.5,
    reducir,
    secundarios: conSecundarios ? { antena: huesos.antena, cuerpo: huesos.cuerpo, raiz: huesos.raiz } : undefined,
  });
  return { rig, cara, huesos };
}

describe('robotRig', () => {
  it('step(NaN) no deja valores NaN', () => {
    const { rig, cara } = crearRig();
    rig.ctrl.playBase('Tablet_Sostener', 0);
    expect(Number.isNaN(rig.step(NaN))).toBe(false);
    expect(Number.isNaN(rig.step(Infinity))).toBe(false);
    expect((cara.morphTargetInfluences ?? []).some((n) => Number.isNaN(n))).toBe(false);
  });

  it('reducir inicial arranca con la tablet en la mano (Tablet_Sostener) sin Tablet_Sacar y despacha LISTO', () => {
    const { rig } = crearRig(true);
    expect(rig.ctrl.baseActiva).toBe('Tablet_Sostener');
    expect(rig.machine.state.reducir).toBe(true);
    rig.step(1 / 60);
    expect(rig.machine.state.estado).not.toBe('INITIALIZING');
    expect(rig.ctrl.snapshot().acciones.some((a) => a.clip === 'Tablet_Sacar')).toBe(false);
  });

  it('sin reducir no arranca ninguna base hasta que RobotModel pone Tablet_Sostener', () => {
    const { rig } = crearRig(false);
    expect(rig.ctrl.baseActiva).toBeNull();
    expect(rig.machine.state.reducir).toBe(false);
  });

  it('scroll brusco rechazado por la máquina no arma el enfriamiento local', () => {
    const { rig } = crearRig();
    rig.ctrl.playBase('Tablet_Sostener', 0);
    rig.step(1 / 60); // LISTO -> IDLE
    rig.dispatch({ tipo: 'EMOCION', estado: 'HAPPY' });
    // máquina en estado que rechaza SURPRISED
    rig.dispatch({ tipo: 'CONVERSACION', fase: 'hablar' });
    rig.movement.setVelocidad(10000);
    rig.step(1 / 60);
    expect(rig.machine.state.estado).toBe('SPEAKING');
    // al quedar libre, el siguiente tick (sin enfriamiento local) debe poder sorprender
    rig.dispatch({ tipo: 'CONVERSACION', fase: 'fin' });
    rig.step(1 / 60);
    expect(rig.machine.state.estado).toBe('SURPRISED');
  });

  it('con el chat abierto el empuje de la emoción no escala los propulsores', () => {
    const correr = (chat: boolean) => {
      const { rig } = crearRig();
      rig.ctrl.playBase('Tablet_Sostener', 0);
      rig.step(1 / 60); // LISTO
      if (chat) rig.dispatch({ tipo: 'INTERACCION', fase: 'interactuar' });
      expect(rig.machine.state.chatAbierto).toBe(chat);
      rig.emotion.express('sorpresa'); // empuje 1.4
      let ultimo = 0;
      for (let i = 0; i < 60; i++) ultimo = rig.step(1 / 30);
      return ultimo;
    };
    const cerrado = correr(false);
    const abierto = correr(true);
    expect(cerrado).toBeGreaterThan(abierto * 1.2);
  });

  describe('inercia secundaria', () => {
    const volarUnPoco = (rig: ReturnType<typeof crearRig>['rig'], seg: number) => {
      for (let t = 0; t < seg; t += 1 / 60) {
        rig.setVuelo(Math.sin(t * 6) * 2500, Math.cos(t * 4) * 2500);
        rig.step(1 / 60);
      }
    };

    it('sin huesos secundarios no hay secundario y setVuelo es inocuo', () => {
      const { rig } = crearRig();
      expect(rig.secundario).toBeNull();
      expect(() => rig.setVuelo(100, 100)).not.toThrow();
    });

    it('mueve antena, cuerpo y raíz con el vuelo y nunca toca brazo_R ni codo_R', () => {
      const { rig, huesos } = crearRig(false, true);
      rig.ctrl.playBase('Tablet_Sostener', 0);
      const brazo = huesos.brazo_R.quaternion.clone();
      const codo = huesos.codo_R.quaternion.clone();
      volarUnPoco(rig, 2);
      expect(huesos.antena.quaternion.angleTo(new Quaternion())).toBeGreaterThan(1e-3);
      expect(huesos.brazo_R.quaternion.angleTo(brazo)).toBe(0);
      expect(huesos.codo_R.quaternion.angleTo(codo)).toBe(0);
      expect(huesos.brazo_R.scale.y).toBe(1);
    });

    it('con movimiento reducido el secundario y la respiración van a 0', () => {
      const { rig, huesos } = crearRig(true, true);
      volarUnPoco(rig, 3);
      expect(rig.secundario?.estado().ganancia).toBe(0);
      expect(huesos.antena.quaternion.angleTo(new Quaternion())).toBe(0);
      expect(huesos.cuerpo.quaternion.angleTo(new Quaternion())).toBe(0);
      expect(huesos.raiz.scale.y).toBe(1);
    });

    it('con el chat abierto la pose del cuerpo queda quieta (tablet proyectada estable)', () => {
      const { rig, huesos } = crearRig(false, true);
      rig.ctrl.playBase('Tablet_Sostener', 0);
      volarUnPoco(rig, 1);
      rig.dispatch({ tipo: 'CLIC' });
      for (let i = 0; i < 60 * 8 && !rig.machine.state.chatAbierto; i++) rig.step(1 / 60);
      expect(rig.machine.state.chatAbierto).toBe(true);
      for (let i = 0; i < 60 * 2; i++) {
        rig.setVuelo(Math.sin(i / 7) * 3000, 0);
        rig.step(1 / 60);
      }
      expect(rig.secundario?.estado().ganancia).toBe(0);
      const q = huesos.cuerpo.quaternion.clone();
      const qa = huesos.antena.quaternion.clone();
      for (let i = 0; i < 60; i++) {
        rig.setVuelo(Math.sin(i / 5) * 3000, 1500);
        rig.step(1 / 60);
        expect(huesos.cuerpo.quaternion.angleTo(q)).toBeLessThan(1e-6);
        expect(huesos.antena.quaternion.angleTo(qa)).toBeLessThan(1e-6);
        expect(huesos.raiz.scale.y).toBe(1);
      }
    });
  });

  describe('setAsomar (falla 4: la cabeza se asoma sobre la tablet)', () => {
    /** Dos rigs gemelos con la raíz girada (el padre de la cabeza no está alineado con el mundo). */
    function gemelos() {
      const a = crearRig();
      const b = crearRig();
      for (const { rig, huesos } of [a, b]) {
        huesos.cabeza.parent!.quaternion.setFromAxisAngle(new Vector3(0, 0, 1), 0.4);
        rig.ctrl.playBase('Tablet_Sostener', 0);
      }
      return { a, b };
    }
    const mundo = (h: { cabeza: { getWorldQuaternion(q: Quaternion): Quaternion } }) => h.cabeza.getWorldQuaternion(new Quaternion());

    it('gira la cabeza sobre +X de mundo, sin acumularse entre fotogramas', () => {
      const { a, b } = gemelos();
      a.rig.setAsomar(0.6);
      for (let i = 0; i < 3; i++) {
        a.rig.step(1 / 60);
        b.rig.step(1 / 60);
        const esperado = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.6).multiply(mundo(b.huesos));
        expect(mundo(a.huesos).angleTo(esperado)).toBeLessThan(1e-6);
      }
    });

    it('0 o un valor no finito dejan la cabeza como la pone el clip', () => {
      const { a, b } = gemelos();
      a.rig.setAsomar(0.6);
      a.rig.setAsomar(Number.NaN);
      a.rig.step(1 / 60);
      b.rig.step(1 / 60);
      expect(mundo(a.huesos).angleTo(mundo(b.huesos))).toBeLessThan(1e-9);
    });
  });
});
