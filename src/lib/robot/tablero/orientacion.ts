/**
 * Qué maqueta del tablero se ve: la decide el peso del morph `UI_Vertical` de las mallas de
 * `TB_UI`. El mixer lo sigue animando aunque las mallas estén `visible = false` (medido), y el clip
 * lo cambia con la pantalla de canto, así que el salto entre maquetas no se nota.
 */
export function esRetratoPorPeso(pesos: readonly number[], previa: boolean): boolean {
  if (pesos.length === 0) return previa;
  const media = pesos.reduce((a, b) => a + b, 0) / pesos.length;
  if (!Number.isFinite(media)) return previa;
  if (media > 0.5) return true;
  if (media < 0.5) return false;
  return previa;
}

/** Pesos actuales de `UI_Vertical` en cada malla (vacío si alguna no tiene el morph). */
export function pesosUiVertical(
  mallas: ReadonlyArray<{ morphTargetDictionary?: Record<string, number>; morphTargetInfluences?: number[] }>,
  morph: string,
): number[] {
  const pesos: number[] = [];
  for (const m of mallas) {
    const i = m.morphTargetDictionary?.[morph];
    const p = i === undefined ? undefined : m.morphTargetInfluences?.[i];
    if (typeof p === 'number') pesos.push(p);
  }
  return pesos;
}
