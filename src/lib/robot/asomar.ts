/**
 * Falla 4 (cara cortada): con el chat abierto la cámara se acerca a la tablet y, con la pose del clip, los ojos
 * quedaban por encima del lienzo o detrás del canto del marco. La cabeza se inclina hacia la cámara (la coronilla
 * hacia +Z y la cara hacia abajo, «asomándose» por encima de la tablet) sobre el eje lateral del robot en mundo.
 * Medido en el GLB v13 con el banco de `scripts/robot/ojos-cara/`: por encima de ~57° la cara cruza el bisel.
 *
 * Lo aplica `robotRig` en `onRetoques` antes de la mirada; `frameLoop` restaura el cuaternión de la cabeza en
 * cada fotograma, así que no se acumula.
 */
import { Quaternion, Vector3 } from 'three';

/** Eje lateral del robot en mundo (+X glTF; el robot mira a +Z y la raíz no gira). */
export const EJE_ASOMAR: Readonly<Vector3> = new Vector3(1, 0, 0);

const padreInv = new Quaternion();
const eje = new Vector3();
const giro = new Quaternion();

/**
 * Gira `local` (cuaternión local de la cabeza) `rad` radianes sobre `ejeMundo`, expresado en el marco del padre:
 * `local' = (P⁻¹ · R(eje, rad) · P) · local`, con `P` el cuaternión de mundo del padre. Positivo = la coronilla va
 * hacia +Z. Con 0 o un valor no finito no hace nada. Modifica y devuelve `local`; sin asignaciones por llamada.
 */
export function inclinarEnMundo(local: Quaternion, padreMundo: Quaternion, rad: number, ejeMundo: Readonly<Vector3> = EJE_ASOMAR): Quaternion {
  if (!Number.isFinite(rad) || rad === 0) return local;
  padreInv.copy(padreMundo).invert();
  eje.copy(ejeMundo).applyQuaternion(padreInv).normalize();
  return local.premultiply(giro.setFromAxisAngle(eje, rad));
}
