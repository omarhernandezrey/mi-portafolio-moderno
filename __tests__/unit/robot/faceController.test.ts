import { FaceController, type FaceCtrl } from '@/lib/robot/faceController';
import { BOCAS, OJOS_FORMA } from '@/lib/robot/emotionDefs';
import { MORPHS } from './helpers';

function crearCara() {
  return {
    morphTargetInfluences: MORPHS.map(() => 0),
    morphTargetDictionary: Object.fromEntries(MORPHS.map((m, i) => [m, i])),
  };
}

function crearCtrl(corriendo: string[] = []) {
  const activos = new Set(corriendo);
  const llamadas: string[] = [];
  const ctrl: FaceCtrl = {
    playFace: (n: string) => {
      llamadas.push(n);
    },
    isFaceRunning: (n: string) => activos.has(n),
  } as FaceCtrl;
  return { ctrl, activos, llamadas };
}

function crear(opts: { corriendo?: string[]; morphsDeClip?: Record<string, string[]> } = {}) {
  const cara = crearCara();
  const { ctrl, activos, llamadas } = crearCtrl(opts.corriendo);
  const face = new FaceController({
    ctrl,
    cara,
    morphsDeClip: opts.morphsDeClip,
    rng: () => 0.5,
    parpadeoAuto: false,
  });
  const v = (m: string) => cara.morphTargetInfluences[MORPHS.indexOf(m as (typeof MORPHS)[number])];
  const correr = (seg: number, mirada?: Parameters<FaceController['apply']>[1]) => {
    for (let t = 0; t < seg; t += 1 / 60) face.apply(1 / 60, mirada);
  };
  return { face, cara, activos, llamadas, v, correr };
}

describe('FaceController', () => {
  it('deja como mucho una forma de ojo y una de boca a la vez', () => {
    const { face, v, correr } = crear();
    for (const id of ['felicidad', 'sorpresa', 'tristeza', 'coqueteria', 'sueno', 'confusion'] as const) {
      face.setEmocion(id, 1);
      correr(1);
      expect(OJOS_FORMA.filter((o) => v(o) > 0.01).length).toBeLessThanOrEqual(1);
      expect(BOCAS.filter((b) => v(b) > 0.01).length).toBeLessThanOrEqual(1);
    }
  });

  it('boca abierta y sonrisa son exclusivas al cambiar de una a otra', () => {
    const { face, v, correr } = crear();
    face.setEmocion('felicidad', 1);
    correr(1);
    expect(v('boca_sonrisa')).toBeGreaterThan(0.9);
    face.setEmocion('risa', 1);
    for (let i = 0; i < 120; i++) {
      correr(1 / 60);
      expect(v('boca_abierta') > 0.15 && v('boca_sonrisa') > 0.15).toBe(false);
    }
    expect(v('boca_abierta')).toBeGreaterThan(0.9);
    expect(v('boca_sonrisa')).toBeLessThan(0.01);
  });

  it('la mirada se suma a los morphs de mirada salvo que la emoción mande en ese eje', () => {
    const libre = crear();
    libre.face.setEmocion('felicidad', 1);
    libre.correr(1, { izquierda: 0, derecha: 0.5, arriba: 0, abajo: 0 });
    expect(libre.v('mirada_derecha')).toBeCloseTo(0.5, 1);

    const pensando = crear();
    pensando.face.setEmocion('pensamiento', 1);
    pensando.correr(1, { izquierda: 0, derecha: 0.5, arriba: 0.6, abajo: 0 });
    // la emoción fija arriba=1 y derecha=0.5: la mirada no se suma encima
    expect(pensando.v('mirada_arriba')).toBeCloseTo(1, 1);
    expect(pensando.v('mirada_derecha')).toBeCloseTo(0.5, 1);
  });

  it('no escribe los morphs que un clip de cara en curso está animando', () => {
    const { face, v, correr, cara } = crear({
      corriendo: ['Parpadeo'],
      morphsDeClip: { Parpadeo: ['ojos_cerrado'] },
    });
    const i = MORPHS.indexOf('ojos_cerrado');
    cara.morphTargetInfluences[i] = 0.77; // lo escribe el mixer
    face.setEmocion('felicidad', 1);
    correr(0.5);
    expect(cara.morphTargetInfluences[i]).toBe(0.77);
    expect(v('boca_sonrisa')).toBeGreaterThan(0.9);
  });

  it('Hablar_Boca anula la boca de la emoción', () => {
    const { face, activos, v, correr } = crear({ morphsDeClip: { Hablar_Boca: [] } });
    face.setEmocion('felicidad', 1);
    correr(1);
    expect(v('boca_sonrisa')).toBeGreaterThan(0.9);
    activos.add('Hablar_Boca');
    correr(1);
    expect(BOCAS.every((b) => v(b) < 0.01)).toBe(true);
  });

  it('escala la emoción por la intensidad', () => {
    const { face, v, correr } = crear();
    face.setEmocion('felicidad', 0.5);
    correr(1);
    expect(v('boca_sonrisa')).toBeCloseTo(0.5, 1);
  });

  it('el guiño es un pulso que vuelve a ojos abiertos', () => {
    const { face, v, correr } = crear();
    face.setEmocion('guino_izq', 1);
    correr(0.3);
    expect(v('guino_L')).toBeGreaterThan(0.5);
    correr(1.5);
    expect(v('guino_L')).toBeLessThan(0.02);
  });

  it('Hablar_Boca corta boca_sonrisa de inmediato (nunca abierta + sonrisa en la malla)', () => {
    const { face, activos, v, correr } = crear({ morphsDeClip: { Hablar_Boca: ['boca_abierta', 'boca_o'] } });
    face.setEmocion('felicidad', 1);
    correr(1);
    expect(v('boca_sonrisa')).toBeGreaterThan(0.3);
    // arranca el clip mientras la sonrisa sigue alta: corte inmediato, sin decaer
    activos.add('Hablar_Boca');
    face.apply(1 / 60);
    expect(v('boca_sonrisa')).toBe(0);
    expect(face.valor('boca_sonrisa')).toBe(0);
  });
});
