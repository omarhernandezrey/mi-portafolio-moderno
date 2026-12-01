import { createRobotRig } from '@/lib/robot/robotRig';
import { prepararClips } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

function crearRig(reducir?: boolean) {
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
  });
  return { rig, cara };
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
});
