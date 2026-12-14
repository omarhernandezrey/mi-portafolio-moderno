/**
 * Preparación de clips del GLB según su capa. Funciones puras: no tocan los
 * clips de entrada (trabajan sobre clones) ni dependen de React.
 */
import { AnimationClip, AnimationUtils, NumberKeyframeTrack, type Mesh, type Object3D } from 'three';
import type { Contrato } from './contract';

export const SUFIJO_SIN_BRAZO = '@sinBrazo';
const EPSILON_CONSTANTE = 1e-4;

export const nombreSinBrazo = (clip: string) => clip + SUFIJO_SIN_BRAZO;
export const nombreBase = (clip: string) =>
  clip.endsWith(SUFIJO_SIN_BRAZO) ? clip.slice(0, -SUFIJO_SIN_BRAZO.length) : clip;

/** Nombre de la malla de la cara en el GLB. */
export const MALLA_CARA = 'EX_Cara';

/**
 * Malla de la cara. Se busca por nombre: desde el v13 `TB_UI` también trae morph targets
 * (`UI_Vertical`) y elegir «la última malla con morphs» podría devolverla en vez de la cara.
 */
export function encontrarCara(escena: Object3D): Mesh {
  let cara: Mesh | undefined;
  escena.traverse((o) => {
    const m = o as Mesh;
    if (!cara && m.isMesh && m.name === MALLA_CARA && m.morphTargetDictionary) cara = m;
  });
  if (!cara) throw new Error(`El GLB no trae la malla ${MALLA_CARA} con morph targets (cara)`);
  return cara;
}

/** Morphs de una malla ordenados por su índice (el orden en que three empaqueta los pesos). */
export function nombresMorphDeMalla(malla: Mesh): string[] {
  const dic = malla.morphTargetDictionary ?? {};
  return Object.entries(dic)
    .sort((a, b) => a[1] - b[1])
    .map(([n]) => n);
}

export interface MorphsSeparados {
  clip: AnimationClip;
  /** Morphs que el clip realmente mueve (los constantes se descartan). */
  movidos: string[];
}

/**
 * three carga los pesos de morph como UN track con todos los morphs
 * intercalados. Se separa en un track por morph (`EX_Cara.morphTargetInfluences[nombre]`)
 * y solo los que cambian, para que un clip de cara no pise la emoción activa.
 */
export function separarMorphs(clip: AnimationClip, nombresMorph: readonly string[]): MorphsSeparados {
  const n = nombresMorph.length;
  const movidos = new Set<string>();
  const copia = clip.clone();
  copia.tracks = copia.tracks.flatMap((t) => {
    if (!t.name.endsWith('.morphTargetInfluences')) return [t];
    if (n === 0 || t.values.length !== t.times.length * n) {
      throw new Error(
        `Clip "${clip.name}": el track ${t.name} trae ${t.values.length} valores, se esperaban ${t.times.length * n} (${n} morphs)`,
      );
    }
    return nombresMorph.flatMap((morph, i) => {
      const valores = new Float32Array(t.times.length);
      for (let k = 0; k < valores.length; k++) valores[k] = t.values[k * n + i];
      const constante = valores.every((v) => Math.abs(v - valores[0]) < EPSILON_CONSTANTE);
      if (constante) return [];
      movidos.add(morph);
      return [new NumberKeyframeTrack(`${t.name}[${morph}]`, Array.from(t.times), Array.from(valores))];
    });
  });
  return { clip: copia, movidos: [...movidos] };
}

export interface ValidacionClips {
  /** Clips del contrato que el GLB no trae (error). */
  faltantes: string[];
  /** Clips del GLB que el contrato no conoce (aviso). */
  sobrantes: string[];
}

export function validarClips(nombresGlb: readonly string[], contrato: Contrato): ValidacionClips {
  const glb = new Set(nombresGlb);
  const esperados = Object.keys(contrato.clips);
  return {
    faltantes: esperados.filter((n) => !glb.has(n)),
    sobrantes: [...glb].filter((n) => !(n in contrato.clips)),
  };
}

export interface ClipsPreparados extends ValidacionClips {
  /** nombre -> clip listo para el mixer (incluye las variantes `Nombre@sinBrazo`). */
  clips: Map<string, AnimationClip>;
  /** Morphs que mueve cada clip de cara (para no escribirlos a mano mientras corre). */
  morphsDeClip: Record<string, string[]>;
}

/**
 * - Cara: separa los morphs.
 * - Movimiento/gesto: los convierte en aditivos (referencia = `referencia_aditiva[clip] ?? 0`)
 *   y crea la variante sin `brazo_R`/`codo_R`.
 * Lanza error si el GLB no trae algún clip del contrato.
 */
export function prepararClips(
  clips: readonly AnimationClip[],
  contrato: Contrato,
  nombresMorph: readonly string[],
): ClipsPreparados {
  const { faltantes, sobrantes } = validarClips(
    clips.map((c) => c.name),
    contrato,
  );
  if (faltantes.length > 0) {
    throw new Error(`El GLB no trae ${faltantes.length} clip(s) del contrato: ${faltantes.join(', ')}`);
  }

  const huesos = contrato.huesos_mano_ocupada.map((h) => h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const manoOcupada = new RegExp(`^(${huesos.join('|')})\\.`);
  const salida = new Map<string, AnimationClip>();
  const morphsDeClip: Record<string, string[]> = {};

  for (const original of clips) {
    const info = contrato.clips[original.name];
    if (!info) continue; // sobrante: se reporta, no se usa

    if (info.capa === 'cara') {
      const { clip, movidos } = separarMorphs(original, nombresMorph);
      morphsDeClip[original.name] = movidos;
      salida.set(clip.name, clip);
    } else if (info.capa === 'base') {
      salida.set(original.name, original.clone());
    } else {
      const normal = original.clone();
      const sinBrazo = original.clone();
      sinBrazo.name = nombreSinBrazo(original.name);
      sinBrazo.tracks = sinBrazo.tracks.filter((t) => !manoOcupada.test(t.name));
      const referencia = contrato.referencia_aditiva[original.name] ?? 0;
      for (const c of [normal, sinBrazo]) AnimationUtils.makeClipAdditive(c, referencia, c, contrato.fps);
      salida.set(normal.name, normal);
      salida.set(sinBrazo.name, sinBrazo);
    }
  }
  return { clips: salida, morphsDeClip, faltantes, sobrantes };
}
