import {
  AnimationClip,
  Bone,
  BoxGeometry,
  BufferAttribute,
  Mesh,
  NumberKeyframeTrack,
  Object3D,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack,
} from 'three';
import { contrato } from '@/lib/robot/contract';

export const MORPHS = contrato.morph_targets;

/** Esqueleto mínimo con los nombres reales del GLB que usan los clips sintéticos. */
export function crearRaiz(): { root: Object3D; cara: Mesh; huesos: Record<string, Bone> } {
  const root = new Object3D();
  const huesos: Record<string, Bone> = {};
  for (const n of ['raiz', 'cuerpo', 'cabeza', 'antena', 'brazo_R', 'codo_R', 'propulsor_inferior', 'propulsor_posterior']) {
    const b = new Bone();
    b.name = n;
    huesos[n] = b;
    root.add(b);
  }
  const geo = new BoxGeometry(1, 1, 1);
  geo.morphAttributes.position = MORPHS.map((n) => {
    const a = new BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    a.name = n;
    return a;
  });
  const cara = new Mesh(geo);
  cara.name = 'EX_Cara';
  cara.updateMorphTargets();
  root.add(cara);
  return { root, cara, huesos };
}

/** Un clip por cada nombre del contrato, con huesos reales (incluidos brazo_R y codo_R). */
export function crearClipsSinteticos(omitir: string[] = []): AnimationClip[] {
  return Object.entries(contrato.clips)
    .filter(([n]) => !omitir.includes(n))
    .map(([nombre, info]) => {
      const t = [0, info.segundos];
      const tracks =
        info.capa === 'cara'
          ? [
              new NumberKeyframeTrack(
                'EX_Cara.morphTargetInfluences',
                t,
                // 18 morphs intercalados: solo `ojos_cerrado` (1) se mueve
                t.flatMap((_, k) => MORPHS.map((m) => (m === 'ojos_cerrado' ? k : 0.25))),
              ),
            ]
          : [
              new VectorKeyframeTrack('cuerpo.position', t, [0, 0, 0, 0, 1, 0]),
              new VectorKeyframeTrack('brazo_R.position', t, [0, 0, 0, 1, 0, 0]),
              new VectorKeyframeTrack('codo_R.position', t, [0, 0, 0, 1, 0, 0]),
              new QuaternionKeyframeTrack('cabeza.quaternion', t, [0, 0, 0, 1, 0, 0.1, 0, 0.995]),
              new VectorKeyframeTrack('propulsor_inferior.scale', t, [1, 1, 1, 2, 2, 2]),
            ];
      return new AnimationClip(nombre, info.segundos, tracks);
    });
}
