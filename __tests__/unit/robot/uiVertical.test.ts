import { AnimationClip, Group, Mesh, NumberKeyframeTrack } from 'three';
import { AnimationController } from '@/lib/robot/animationController';
import { encontrarCara, nombresMorphDeMalla, prepararClips } from '@/lib/robot/clipPrep';
import { contrato, parseContrato } from '@/lib/robot/contract';
import { FaceController, type FaceCtrl } from '@/lib/robot/faceController';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

const { malla: MALLA_UI, morph: MORPH_UI } = contrato.ui_vertical;

function crear() {
  const { root, ui, cara } = crearRaiz();
  const preparados = prepararClips(crearClipsSinteticos(), contrato, MORPHS);
  const ctrl = new AnimationController(root, preparados, contrato, {});
  return { ctrl, ui, cara, root };
}
const avanzar = (c: AnimationController, s: number, paso = 0.05) => {
  for (let t = 0; t < s - 1e-9; t += paso) c.update(paso);
};

describe('contrato: ui_vertical', () => {
  it('describe TB_UI/UI_Vertical y los 3 clips base verticales', () => {
    expect(MALLA_UI).toBe('TB_UI');
    expect(MORPH_UI).toBe('UI_Vertical');
    expect(contrato.ui_vertical.clips).toEqual({
      Tablet_Presentar_Vertical: { peso_inicial: 0, peso_final: 1 },
      Tablet_Conversar_Vertical: { peso_inicial: 1, peso_final: 1 },
      Tablet_Retirar_Vertical: { peso_inicial: 1, peso_final: 0 },
    });
  });

  it('el esquema rechaza campos desconocidos, pesos fuera de rango y clips que no son base', () => {
    const base = JSON.parse(JSON.stringify(contrato));
    const con = (f: (c: typeof base) => void) => {
      const c = JSON.parse(JSON.stringify(base));
      f(c);
      return c;
    };
    expect(() => parseContrato(con((c) => (c.ui_vertical.extra = 1)))).toThrow(/ui_vertical/);
    expect(() => parseContrato(con((c) => (c.ui_vertical.clips.Tablet_Conversar_Vertical.peso_final = 2)))).toThrow(/ui_vertical/);
    expect(() => parseContrato(con((c) => (c.ui_vertical.clips.Parpadeo = { peso_inicial: 0, peso_final: 1 })))).toThrow(
      /no es un clip base/,
    );
    expect(() => parseContrato(con((c) => delete c.ui_vertical))).toThrow(/ui_vertical/);
  });
});

describe('morph UI_Vertical en los clips base', () => {
  it('prepararClips conserva el track de TB_UI en los 3 clips verticales y en ningún otro', () => {
    const r = prepararClips(crearClipsSinteticos(), contrato, MORPHS);
    for (const [clip, c] of r.clips) {
      const tiene = c.tracks.some((t) => t.name === `${MALLA_UI}.morphTargetInfluences`);
      expect(tiene).toBe(clip in contrato.ui_vertical.clips);
    }
    const presentar = r.clips.get('Tablet_Presentar_Vertical')!.tracks.find((t) => t.name.startsWith(MALLA_UI))!;
    expect(Array.from(presentar.values)).toEqual([0, 1]);
  });

  it('un clip de cara no arrastra tracks de TB_UI y la cara se elige por nombre, no por diccionario', () => {
    const { root, cara, ui } = crearRaiz();
    // TB_UI queda DESPUÉS de EX_Cara y también tiene morphTargetDictionary: el "último con morphs" sería TB_UI.
    expect(nombresMorphDeMalla(ui)).toEqual([MORPH_UI]);
    expect(encontrarCara(root)).toBe(cara);
    const sinCara = new Group();
    sinCara.add(new Mesh());
    expect(() => encontrarCara(sinCara)).toThrow(/EX_Cara/);
  });

  it('FaceController solo escribe EX_Cara: TB_UI no se toca', () => {
    const { cara, ui } = crearRaiz();
    ui.morphTargetInfluences![0] = 1;
    const ctrl = { playFace: () => undefined, isFaceRunning: () => false } as unknown as FaceCtrl;
    const face = new FaceController({ ctrl, cara, morphsDeClip: {}, rng: () => 0.5 });
    face.setEmocion('felicidad');
    for (let i = 0; i < 120; i++) face.apply(1 / 30);
    expect(cara.morphTargetInfluences!.some((v) => v > 0)).toBe(true);
    expect(ui.morphTargetInfluences![0]).toBe(1);
  });

  it('vertical -> apaisado: el morph vuelve a 0 sin código extra (three restaura el original)', () => {
    const { ctrl, ui } = crear();
    const w = () => ui.morphTargetInfluences![0];
    ctrl.playBase('Tablet_Presentar_Vertical', 0);
    avanzar(ctrl, 0.75);
    expect(w()).toBeGreaterThan(0.3);
    expect(w()).toBeLessThan(0.7);
    avanzar(ctrl, 1); // termina el Presentar y encadena Conversar_Vertical
    expect(ctrl.baseActiva).toBe('Tablet_Conversar_Vertical');
    expect(w()).toBeCloseTo(1, 5);

    ctrl.playBase('Tablet_Retirar', 0.4); // a una base apaisada, con fundido
    avanzar(ctrl, 0.2);
    expect(w()).toBeGreaterThan(0);
    expect(w()).toBeLessThan(1);
    avanzar(ctrl, 0.5);
    expect(w()).toBe(0);

    ctrl.playBase('Tablet_Presentar_Vertical', 0);
    avanzar(ctrl, 1.2);
    ctrl.playBase('Tablet_Conversar', 0); // corte seco
    avanzar(ctrl, 0.1);
    expect(w()).toBe(0);
    ctrl.dispose();
  });

  it('Retirar_Vertical termina en 0', () => {
    const { ctrl, ui } = crear();
    ctrl.playBase('Tablet_Conversar_Vertical', 0);
    avanzar(ctrl, 0.5);
    expect(ui.morphTargetInfluences![0]).toBeCloseTo(1, 5);
    ctrl.playBase('Tablet_Retirar_Vertical', 0);
    avanzar(ctrl, 1.45);
    expect(ui.morphTargetInfluences![0]).toBeCloseTo(0, 1);
    ctrl.dispose();
  });
});

describe('nombre del track', () => {
  it('es <malla>.morphTargetInfluences (un valor por fotograma: un solo morph)', () => {
    const c = new AnimationClip('x', 1, [new NumberKeyframeTrack(`${MALLA_UI}.morphTargetInfluences`, [0, 1], [0, 1])]);
    expect(c.tracks[0].name).toBe('TB_UI.morphTargetInfluences');
  });
});
