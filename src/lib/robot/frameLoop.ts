/**
 * Orden por fotograma del contrato (LEEME §Mirada):
 *  1. restaurar lo que se retocó el fotograma anterior (cuaternión de `cabeza` y de los huesos de
 *     `retocados.cuaterniones` —antena, cuerpo—, escala de propulsores y de `retocados.escalas` —raiz—);
 *  2. gancho de morphs (fase 3: emoción + mirada de ojos);
 *  3. mixer.update;
 *  4. guardar lo que dejó el mixer;
 *  5. retoques en vivo (fase 3: mirada de cabeza, empuje de emoción).
 * El mixer solo escribe un valor cuando cambia: sin la restauración, un retoque
 * se acumularía cada fotograma en cuanto la animación se queda quieta.
 */
import { Quaternion, type Object3D, Vector3 } from 'three';
import type { AnimationController } from './animationController';

export interface FrameLoopOptions {
  controller: Pick<AnimationController, 'update'>;
  cabeza: Object3D;
  /** En el orden del contrato: el primero (`propulsor_inferior`) es el canal de empuje. */
  propulsores: readonly Object3D[];
  /** Otros huesos que `onRetoques` toca: se restauran igual que la cabeza (cuaternión) y los propulsores (escala). */
  retocados?: { cuaterniones?: readonly Object3D[]; escalas?: readonly Object3D[] };
  /** Fase 3: aplica los morphs de la emoción y la mirada antes del mixer. */
  onMorphs?: (dt: number) => void;
  /**
   * Retoques en vivo tras el mixer; recibe el empuje leído del clip y puede
   * devolver el empuje final (p. ej. multiplicado por el de la emoción).
   */
  onRetoques?: (dt: number, empuje: number) => number | void;
}

export interface FrameLoop {
  /** Avanza un fotograma y devuelve el empuje final (`propulsor_inferior.scale.x` x emoción) para efectos. */
  step(dt: number): number;
}

export function createFrameLoop(opts: FrameLoopOptions): FrameLoop {
  const { controller, cabeza, propulsores } = opts;
  if (propulsores.length === 0) throw new Error('frameLoop: se necesita al menos un propulsor');
  const cabezaMixer = new Quaternion().copy(cabeza.quaternion);
  const escalaMixer = propulsores.map((p) => new Vector3().copy(p.scale));
  const cuats = opts.retocados?.cuaterniones ?? [];
  const cuatMixer = cuats.map((o) => new Quaternion().copy(o.quaternion));
  const escs = opts.retocados?.escalas ?? [];
  const escMixer = escs.map((o) => new Vector3().copy(o.scale));

  return {
    step(dt) {
      cabeza.quaternion.copy(cabezaMixer);
      for (let i = 0; i < propulsores.length; i++) propulsores[i].scale.copy(escalaMixer[i]);
      for (let i = 0; i < cuats.length; i++) cuats[i].quaternion.copy(cuatMixer[i]);
      for (let i = 0; i < escs.length; i++) escs[i].scale.copy(escMixer[i]);

      opts.onMorphs?.(dt);

      controller.update(dt);

      cabezaMixer.copy(cabeza.quaternion);
      for (let i = 0; i < propulsores.length; i++) escalaMixer[i].copy(propulsores[i].scale);
      for (let i = 0; i < cuats.length; i++) cuatMixer[i].copy(cuats[i].quaternion);
      for (let i = 0; i < escs.length; i++) escMixer[i].copy(escs[i].scale);

      const empuje = propulsores[0].scale.x;
      const final = opts.onRetoques?.(dt, empuje);
      return typeof final === 'number' ? final : empuje;
    },
  };
}
