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

describe('FaceController: parpadeo natural', () => {
  function conParpadeo(rngVals: number[], extra: { corriendo?: string[]; morphsDeClip?: Record<string, string[]> } = {}) {
    const cara = crearCara();
    const { ctrl, llamadas } = crearCtrl(extra.corriendo);
    let i = 0;
    const face = new FaceController({
      ctrl,
      cara,
      morphsDeClip: extra.morphsDeClip,
      rng: () => rngVals[i++ % rngVals.length],
    });
    const cerrado = () => cara.morphTargetInfluences[MORPHS.indexOf('ojos_cerrado')];
    const paso = (seg: number, dt = 1 / 120) => {
      let max = 0;
      const serie: number[] = [];
      for (let t = 0; t < seg - 1e-9; t += dt) {
        face.apply(dt);
        max = Math.max(max, cerrado());
        serie.push(cerrado());
      }
      return { max, serie };
    };
    return { face, cara, llamadas, cerrado, paso };
  }

  it('cierra en ~70 ms, pausa 40 ms y abre en ~160 ms (por código, sin clip)', () => {
    // rng 0 -> espera mínima 1.8 s; el segundo rng() (0.9) descarta el doble parpadeo
    const { paso, llamadas, cerrado, face } = conParpadeo([0, 0.9]);
    paso(1.79);
    expect(cerrado()).toBe(0);
    paso(0.03); // 30 ms tras el inicio: a medio cierre
    expect(cerrado()).toBeGreaterThan(0.1);
    expect(cerrado()).toBeLessThan(0.9);
    paso(0.06); // ~90 ms: en la pausa
    expect(cerrado()).toBeCloseTo(1, 2);
    paso(0.1); // ~190 ms: abriendo
    expect(cerrado()).toBeGreaterThan(0.02);
    expect(cerrado()).toBeLessThan(0.9);
    paso(0.2);
    expect(cerrado()).toBe(0);
    expect(llamadas).not.toContain('Parpadeo');
    expect(face.valor('ojos_cerrado')).toBe(0);
  });

  it('15 % de los parpadeos son dobles: el segundo llega ~0.2 s después del primero', () => {
    // 1.er rng: espera; 2.º rng: 0.05 < 0.15 -> doble; luego intervalos largos
    const { paso } = conParpadeo([0, 0, 0, 0.05, 1, 1]);
    paso(1.79);
    const { serie } = paso(1.2);
    const picos = serie.filter((v, k) => v >= 0.99 && (serie[k - 1] ?? 0) < 0.99).length;
    expect(picos).toBe(2);
  });

  it('parpadear() dispara uno y respeta el refractario de 0.8 s', () => {
    const { face, paso } = conParpadeo([1, 0.9]);
    paso(1);
    expect(face.parpadear()).toBe(true);
    paso(0.3);
    expect(face.parpadear()).toBe(false); // otro a < 0.8 s
    paso(0.7);
    expect(face.parpadear()).toBe(true);
  });

  it('no parpadea con la forma de ojos ya cerrada, con parpadeoAuto apagado ni con un clip de ojos activo', () => {
    const dormida = conParpadeo([0.5, 0.9]);
    dormida.face.setEmocion('sueno', 1);
    expect(dormida.face.parpadear()).toBe(false);
    const apagado = conParpadeo([0.5, 0.9]);
    apagado.face.setParpadeoAuto(false);
    expect(apagado.face.parpadear()).toBe(false);
    const clip = conParpadeo([0.5, 0.9], { corriendo: ['Guino'], morphsDeClip: { Guino: ['guino_L'] } });
    expect(clip.face.parpadear()).toBe(false);
  });

  it('mientras parpadea apaga la otra forma de ojos (uno a la vez)', () => {
    const { face, paso, cara } = conParpadeo([1, 0.9]);
    face.setEmocion('felicidad', 1);
    paso(1);
    face.parpadear();
    for (let k = 0; k < 40; k++) {
      face.apply(1 / 120);
      expect(OJOS_FORMA.filter((o) => cara.morphTargetInfluences[MORPHS.indexOf(o)] > 0.55).length).toBeLessThanOrEqual(1);
    }
  });
});

describe('FaceController: ataque, relajación y pop', () => {
  it('sube más rápido de lo que baja', () => {
    const { face, v, correr } = crear();
    face.setEmocion('felicidad', 0.5);
    correr(0.1);
    const subida = v('boca_sonrisa');
    correr(1);
    face.setEmocion('neutra', 1);
    correr(0.1);
    const bajada = 0.5 - v('boca_sonrisa');
    expect(subida).toBeGreaterThan(bajada);
  });

  it('al cambiar de emoción el morph que sube se pasa un poco y nunca supera 1.06', () => {
    const { face, v, correr } = crear();
    face.setEmocion('felicidad', 0.9);
    let max = 0;
    for (let i = 0; i < 90; i++) {
      correr(1 / 60);
      max = Math.max(max, v('boca_sonrisa'));
    }
    expect(max).toBeGreaterThan(0.9);
    expect(max).toBeLessThanOrEqual(1.06 + 1e-9);
    expect(v('boca_sonrisa')).toBeCloseTo(0.9, 1);
  });

  it('el pop no se corta al pasarse: sigue en el resorte, sin saltos de un fotograma, y asienta', () => {
    const { face, v, correr } = crear();
    face.setEmocion('felicidad', 0.9);
    const serie: number[] = [];
    for (let i = 0; i < 240; i++) {
      correr(1 / 60);
      serie.push(v('boca_sonrisa'));
    }
    const max = Math.max(...serie);
    const iMax = serie.indexOf(max);
    expect(max).toBeGreaterThan(0.9); // se pasa
    expect(serie.slice(iMax).some((x) => x < max - 1e-6)).toBe(true); // vuelve
    // sin escalones tras el pico (antes cortaba del resorte al suavizado): pasos pequeños y continuos
    for (let i = iMax + 1; i < serie.length; i++) expect(Math.abs(serie[i] - serie[i - 1])).toBeLessThan(0.02);
    expect(serie[serie.length - 1]).toBeCloseTo(0.9, 3);
  });

  it('con movimiento reducido no hay pop: sube exponencial sin pasarse', () => {
    const { face, v, correr } = crear();
    face.setReducido(true);
    face.setEmocion('felicidad', 0.9);
    let max = 0;
    for (let i = 0; i < 240; i++) {
      correr(1 / 60);
      max = Math.max(max, v('boca_sonrisa'));
    }
    expect(max).toBeLessThanOrEqual(0.9 + 1e-6);
    expect(v('boca_sonrisa')).toBeCloseTo(0.9, 2);
  });
});
