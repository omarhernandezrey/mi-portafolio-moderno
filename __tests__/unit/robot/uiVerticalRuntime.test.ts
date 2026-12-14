import { readFileSync } from 'fs';
import { join } from 'path';
import { BoxGeometry, BufferAttribute, Group, Mesh, NumberKeyframeTrack, Object3D } from 'three';
import { mallasUi, prepararClips, validarUiVertical } from '@/lib/robot/clipPrep';
import { contrato } from '@/lib/robot/contract';
import { MORPHS, crearClipsSinteticos, crearRaiz } from './helpers';

const { malla: MALLA_UI, morph: MORPH_UI, clips: PESOS } = contrato.ui_vertical;

/** Malla con el morph de la interfaz (opcionalmente con otro morph delante, para probar índices). */
function mallaConMorph(nombre: string, morphs: string[] = [MORPH_UI]): Mesh {
  const geo = new BoxGeometry(1, 1, 1);
  geo.morphAttributes.position = morphs.map((n) => {
    const a = new BufferAttribute(new Float32Array(geo.attributes.position.count * 3), 3);
    a.name = n;
    return a;
  });
  const m = new Mesh(geo);
  m.name = nombre;
  m.updateMorphTargets();
  return m;
}

/** Como el GLB real: `TB_UI` es un Group con una malla por primitiva (TB_UI_1…TB_UI_4). */
function escenaConGrupo(): { root: Object3D; hijas: Mesh[] } {
  const { root, ui } = crearRaiz();
  root.remove(ui);
  const grupo = new Group();
  grupo.name = MALLA_UI;
  const hijas = [1, 2, 3, 4].map((k) => mallaConMorph(`${MALLA_UI}_${k}`));
  grupo.add(...hijas);
  root.add(grupo);
  return { root, hijas };
}

/** Clips sintéticos con un track de pesos por malla hija (lo que exporta el GLTFLoader). */
function clipsParaGrupo(hijas: Mesh[]) {
  const clips = crearClipsSinteticos();
  for (const c of clips) {
    const p = PESOS[c.name];
    c.tracks = c.tracks.filter((t) => !t.name.startsWith(`${MALLA_UI}.`));
    if (!p) continue;
    for (const h of hijas) {
      c.tracks.push(new NumberKeyframeTrack(`${h.name}.morphTargetInfluences`, [0, c.duration], [p.peso_inicial, p.peso_final]));
    }
  }
  return prepararClips(clips, contrato, MORPHS).clips;
}

describe('validarUiVertical (tiempo de ejecución)', () => {
  it('una malla simple con los clips del contrato no da problemas', () => {
    const { root } = crearRaiz();
    expect(validarUiVertical(root, prepararClips(crearClipsSinteticos(), contrato, MORPHS).clips, contrato)).toEqual([]);
  });

  it('acepta TB_UI como Group de primitivas, igual que lo carga el GLTFLoader', () => {
    const { root, hijas } = escenaConGrupo();
    expect(mallasUi(root, MALLA_UI)).toHaveLength(4);
    expect(validarUiVertical(root, clipsParaGrupo(hijas), contrato)).toEqual([]);
  });

  it('sin la malla lo dice y no lanza', () => {
    const { root, ui } = crearRaiz();
    root.remove(ui);
    const clips = prepararClips(crearClipsSinteticos(), contrato, MORPHS).clips;
    expect(validarUiVertical(root, clips, contrato)).toEqual([`El GLB no trae la malla ${MALLA_UI}`]);
  });

  it('detecta una primitiva sin el morph y una sin track en un clip vertical', () => {
    const { root, hijas } = escenaConGrupo();
    const clips = clipsParaGrupo(hijas.slice(0, 3));
    const grupo = root.getObjectByName(MALLA_UI)!;
    grupo.remove(hijas[3]);
    grupo.add(mallaConMorph(hijas[3].name, ['otro']));
    const problemas = validarUiVertical(root, clips, contrato);
    expect(problemas).toContain(`${hijas[3].name} no tiene el morph ${MORPH_UI}`);
    expect(problemas.some((p) => p.startsWith('Tablet_Presentar_Vertical no anima'))).toBe(true);
  });

  it('detecta pesos distintos a los del contrato y respeta el índice del morph', () => {
    const { root } = crearRaiz();
    const ui = root.getObjectByName(MALLA_UI)!;
    root.remove(ui);
    root.add(mallaConMorph(MALLA_UI, ['otro', MORPH_UI]));
    const clips = crearClipsSinteticos().map((c) => {
      const p = PESOS[c.name];
      if (!p) return c;
      c.tracks = c.tracks.filter((t) => !t.name.startsWith(`${MALLA_UI}.`));
      // Dos morphs intercalados: [otro, UI_Vertical] por fotograma. Retirar llega a 0.5 en vez de 0.
      const final = c.name === 'Tablet_Retirar_Vertical' ? 0.5 : p.peso_final;
      c.tracks.push(new NumberKeyframeTrack(`${MALLA_UI}.morphTargetInfluences`, [0, c.duration], [9, p.peso_inicial, 9, final]));
      return c;
    });
    const problemas = validarUiVertical(root, prepararClips(clips, contrato, MORPHS).clips, contrato);
    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toMatch(/^Tablet_Retirar_Vertical: UI_Vertical en TB_UI va de 1\.00 a 0\.50/);
  });

  it('avisa si un clip que no es vertical mueve la interfaz o si falta un clip vertical', () => {
    const { root } = crearRaiz();
    const clips = new Map(prepararClips(crearClipsSinteticos(), contrato, MORPHS).clips);
    const sostener = clips.get('Tablet_Sostener')!.clone();
    sostener.tracks.push(new NumberKeyframeTrack(`${MALLA_UI}.morphTargetInfluences`, [0, 1], [0, 1]));
    clips.set('Tablet_Sostener', sostener);
    clips.delete('Tablet_Conversar_Vertical');
    expect(validarUiVertical(root, clips, contrato)).toEqual([
      `Tablet_Sostener mueve ${MORPH_UI} y no es un clip vertical`,
      'Falta el clip vertical Tablet_Conversar_Vertical',
    ]);
  });
});

/**
 * El GLB publicado, leído sin decodificar Draco: JSON del glTF + buffer binario. Las animaciones
 * no van comprimidas, así que los pesos del morph se leen tal cual.
 */
describe(`GLB publicado (${contrato.archivo}): interfaz vertical`, () => {
  const bin = readFileSync(join(process.cwd(), 'public/models/robotcito', contrato.archivo));
  const largoJson = bin.readUInt32LE(12);
  const gltf = JSON.parse(bin.subarray(20, 20 + largoJson).toString('utf8'));
  const inicioBin = 20 + largoJson + 8;

  const leerFloats = (indiceAccessor: number): Float32Array => {
    const acc = gltf.accessors[indiceAccessor];
    const vista = gltf.bufferViews[acc.bufferView];
    expect(acc.componentType).toBe(5126); // FLOAT
    const desde = inicioBin + (vista.byteOffset ?? 0) + (acc.byteOffset ?? 0);
    const copia = Uint8Array.from(bin.subarray(desde, desde + acc.count * 4));
    return new Float32Array(copia.buffer);
  };

  const indiceNodo = gltf.nodes.findIndex((n: { name?: string }) => n.name === MALLA_UI);

  it(`trae el nodo ${MALLA_UI} con el morph ${MORPH_UI} en todas sus primitivas`, () => {
    expect(indiceNodo).toBeGreaterThanOrEqual(0);
    const mesh = gltf.meshes[gltf.nodes[indiceNodo].mesh];
    expect(mesh.extras?.targetNames).toEqual([MORPH_UI]);
    for (const p of mesh.primitives) expect(p.targets).toHaveLength(1);
  });

  it('solo los clips verticales animan el morph, con los pesos del contrato', () => {
    const vistos: string[] = [];
    for (const anim of gltf.animations as { name: string; channels: { sampler: number; target: { node: number; path: string } }[]; samplers: { output: number }[] }[]) {
      const canales = anim.channels.filter((c) => c.target.node === indiceNodo && c.target.path === 'weights');
      const p = PESOS[anim.name];
      if (!p) {
        expect(`${anim.name}: ${canales.length}`).toBe(`${anim.name}: 0`);
        continue;
      }
      expect(canales).toHaveLength(1);
      const valores = leerFloats(anim.samplers[canales[0].sampler].output);
      expect(valores[0]).toBeCloseTo(p.peso_inicial, 3);
      expect(valores[valores.length - 1]).toBeCloseTo(p.peso_final, 3);
      vistos.push(anim.name);
    }
    expect(vistos.sort()).toEqual(Object.keys(PESOS).sort());
  });
});
