import { AdditiveAnimationBlendMode, AnimationClip, NumberKeyframeTrack, VectorKeyframeTrack } from 'three';
import { contrato } from '@/lib/robot/contract';
import { nombresMorphDeMalla, prepararClips, separarMorphs, validarClips } from '@/lib/robot/clipPrep';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

describe('separarMorphs', () => {
  const nombres = ['a', 'b', 'c'];
  const clip = new AnimationClip('Cara', 1, [
    // 2 fotogramas x 3 morphs intercalados: a constante 0, b 0->1, c constante 0.5
    new NumberKeyframeTrack('EX_Cara.morphTargetInfluences', [0, 1], [0, 0, 0.5, 0, 1, 0.5]),
    new VectorKeyframeTrack('cuerpo.position', [0, 1], [0, 0, 0, 0, 1, 0]),
  ]);

  it('deja un track por morph y descarta los constantes', () => {
    const { clip: r, movidos } = separarMorphs(clip, nombres);
    expect(movidos).toEqual(['b']);
    const nombresTrack = r.tracks.map((t) => t.name);
    expect(nombresTrack).toContain('EX_Cara.morphTargetInfluences[b]');
    expect(nombresTrack).not.toContain('EX_Cara.morphTargetInfluences[a]');
    expect(nombresTrack).not.toContain('EX_Cara.morphTargetInfluences[c]');
    expect(nombresTrack).toContain('cuerpo.position');
    const b = r.tracks.find((t) => t.name.endsWith('[b]'))!;
    expect(Array.from(b.values)).toEqual([0, 1]);
  });

  it('no muta el clip de entrada', () => {
    separarMorphs(clip, nombres);
    expect(clip.tracks[0].name).toBe('EX_Cara.morphTargetInfluences');
    expect(clip.tracks[0].values).toHaveLength(6);
  });

  it('falla si el número de morphs no cuadra', () => {
    expect(() => separarMorphs(clip, ['a', 'b'])).toThrow(/valores/);
  });
});

describe('nombresMorphDeMalla', () => {
  it('devuelve los morphs ordenados por índice', () => {
    expect(nombresMorphDeMalla(crearRaiz().cara)).toEqual(MORPHS);
  });
});

describe('validarClips', () => {
  it('reporta faltantes y sobrantes', () => {
    const nombres = Object.keys(contrato.clips).filter((n) => n !== 'Saludo');
    const v = validarClips([...nombres, 'Extra'], contrato);
    expect(v.faltantes).toEqual(['Saludo']);
    expect(v.sobrantes).toEqual(['Extra']);
  });
});

describe('prepararClips', () => {
  const r = prepararClips(crearClipsSinteticos(), contrato, MORPHS);

  it('trae los 34 clips y 23 variantes @sinBrazo', () => {
    const aditivos = Object.values(contrato.clips).filter((c) => c.capa === 'movimiento' || c.capa === 'gesto');
    expect(r.faltantes).toEqual([]);
    expect(r.clips.size).toBe(34 + aditivos.length);
    expect(r.clips.has('Gesto_Feliz@sinBrazo')).toBe(true);
    expect(r.clips.has('Tablet_Sacar@sinBrazo')).toBe(false);
  });

  it('convierte los aditivos (referencia fotograma 0) y deja las bases tal cual', () => {
    const gesto = r.clips.get('Gesto_Feliz')!;
    expect(gesto.blendMode).toBe(AdditiveAnimationBlendMode);
    const cuerpo = gesto.tracks.find((t) => t.name === 'cuerpo.position')!;
    expect(Array.from(cuerpo.values)).toEqual([0, 0, 0, 0, 1, 0]); // original menos su primer fotograma (ya era 0)
    expect(r.clips.get('Tablet_Sacar')!.blendMode).not.toBe(AdditiveAnimationBlendMode);
  });

  it('usa referencia_aditiva para Propulsion_Inicio (su fotograma 36 = último)', () => {
    const inicio = r.clips.get('Propulsion_Inicio')!;
    const escala = inicio.tracks.find((t) => t.name === 'propulsor_inferior.scale')!;
    expect(Array.from(escala.values)).toEqual([-1, -1, -1, 0, 0, 0]);
  });

  it('la variante @sinBrazo no trae brazo_R ni codo_R', () => {
    const normal = r.clips.get('Gesto_Pensar')!.tracks.map((t) => t.name);
    const sin = r.clips.get('Gesto_Pensar@sinBrazo')!.tracks.map((t) => t.name);
    expect(normal.some((n) => n.startsWith('brazo_R.'))).toBe(true);
    expect(normal.some((n) => n.startsWith('codo_R.'))).toBe(true);
    expect(sin.some((n) => /^(brazo_R|codo_R)\./.test(n))).toBe(false);
    expect(sin).toContain('cuerpo.position');
    expect(r.clips.get('Gesto_Pensar@sinBrazo')!.blendMode).toBe(AdditiveAnimationBlendMode);
  });

  it('separa los morphs de los clips de cara y los registra', () => {
    expect(r.morphsDeClip.Parpadeo).toEqual(['ojos_cerrado']);
    expect(r.clips.get('Parpadeo')!.tracks.map((t) => t.name)).toEqual([
      'EX_Cara.morphTargetInfluences[ojos_cerrado]',
    ]);
  });

  it('no muta los clips de entrada', () => {
    const entrada = crearClipsSinteticos();
    prepararClips(entrada, contrato, MORPHS);
    const g = entrada.find((c) => c.name === 'Gesto_Feliz')!;
    expect(g.blendMode).not.toBe(AdditiveAnimationBlendMode);
    expect(g.tracks.some((t) => t.name.startsWith('brazo_R.'))).toBe(true);
  });

  it('lanza si el GLB no trae algún clip del contrato', () => {
    expect(() => prepararClips(crearClipsSinteticos(['Saludo', 'Guino']), contrato, MORPHS)).toThrow(/Saludo, Guino/);
  });

  it('ignora y reporta los clips sobrantes', () => {
    const extra = new AnimationClip('Extra', 1, []);
    const res = prepararClips([...crearClipsSinteticos(), extra], contrato, MORPHS);
    expect(res.sobrantes).toEqual(['Extra']);
    expect(res.clips.has('Extra')).toBe(false);
  });
});
