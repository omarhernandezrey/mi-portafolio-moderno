/**
 * Falla 4 (cara cortada): con el chat abierto los ojos deben verse enteros sobre la tablet, sin perder la
 * falla 3 (la cámara de escritorio no se acerca ni se aleja: solo sube). El fixture sale del GLB real
 * (`scripts/robot/ojos-cara/exportar.mjs`, skinning de three): ojos en coordenadas locales del hueso
 * `cabeza`, su TRS local y la matriz de mundo del padre en tres instantes de cada clip de conversación,
 * y los cantos del marco de la tablet en mundo. Aquí se compone con el código de producción —
 * `primerPlano`, `cabeceoAsomar` e `inclinarEnMundo`— y se proyecta como `Encuadre` (cámara en (0, y, d)
 * mirando a (0, y, 0), FOV 30).
 */
jest.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => undefined, useThree: () => undefined }));
jest.mock('@react-three/drei', () => ({ Environment: () => null, Lightformer: () => null }));
jest.mock('@/components/robot/RobotModel', () => ({ RobotModel: () => null }));
jest.mock('@/components/robot/TabletScreenAnchor', () => ({ TabletScreenAnchor: () => null }));

import { Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { cabeceoAsomar, primerPlano, type ModoEncuadre } from '@/components/robot/RobotScene';
import { inclinarEnMundo } from '@/lib/robot/asomar';
import fixture from '../../fixtures/robot/ojos-cara.json';

type Punto = [number, number, number];
interface Pose {
  clip: string;
  t: number;
  padre: number[];
  cabeza: { posicion: Punto; cuaternion: [number, number, number, number]; escala: Punto };
  ojos: Punto[];
  marcoArriba: Punto[];
  marcoAbajo: Punto[];
}
const poses = (fixture as { poses: Pose[] }).poses;
const FOV = 30;
const GRADO = Math.PI / 180;

interface Medida {
  ojosArriba: number;
  ojosAbajo: number;
  ojosIzq: number;
  ojosDer: number;
  marcoArriba: number;
  marcoAbajo: number;
}

/** Px (desde arriba) de ojos y marco con la cámara dada y la cabeza inclinada `rad` por `inclinarEnMundo`. */
function medir(pose: Pose, ancho: number, alto: number, y: number, distancia: number, rad: number): Medida {
  const camara = new PerspectiveCamera(FOV, ancho / alto, 0.01, 100);
  camara.position.set(0, y, distancia);
  camara.lookAt(0, y, 0);
  camara.updateMatrixWorld();
  const padre = new Matrix4().fromArray(pose.padre);
  const qPadre = new Quaternion();
  padre.decompose(new Vector3(), qPadre, new Vector3());
  const local = new Quaternion(...pose.cabeza.cuaternion);
  inclinarEnMundo(local, qPadre, rad);
  const mundo = padre.clone().multiply(new Matrix4().compose(new Vector3(...pose.cabeza.posicion), local, new Vector3(...pose.cabeza.escala)));
  const px = (p: Vector3) => ((1 - p.project(camara).y) / 2) * alto;
  const ojosMundo = pose.ojos.map((o) => new Vector3(...o).applyMatrix4(mundo));
  const ojos = ojosMundo.map((o) => px(o.clone()));
  const ojosX = ojosMundo.map((o) => ((1 + o.project(camara).x) / 2) * ancho);
  const arriba = pose.marcoArriba.map((m) => px(new Vector3(...m)));
  const abajo = pose.marcoAbajo.map((m) => px(new Vector3(...m)));
  return {
    ojosArriba: Math.min(...ojos),
    ojosAbajo: Math.max(...ojos),
    ojosIzq: Math.min(...ojosX),
    ojosDer: Math.max(...ojosX),
    marcoArriba: Math.min(...arriba),
    marcoAbajo: Math.max(...abajo),
  };
}

/**
 * Peor caso sobre los instantes del clip. `visible` es la fracción del recuadro de los ojos que queda a la vista:
 * la del alto (entre el borde superior del lienzo y el marco) por la del ancho (dentro del lienzo).
 */
function peorCaso(clip: string, ancho: number, alto: number, modo: ModoEncuadre) {
  const aspecto = ancho / alto;
  const { y, distancia } = primerPlano(aspecto, FOV, modo);
  const rad = cabeceoAsomar(aspecto, modo);
  const ms = poses.filter((p) => p.clip === clip).map((p) => medir(p, ancho, alto, y, distancia, rad));
  const ojosArriba = Math.min(...ms.map((m) => m.ojosArriba));
  const ojosAbajo = Math.max(...ms.map((m) => m.ojosAbajo));
  const marcoArriba = Math.min(...ms.map((m) => m.marcoArriba));
  const marcoAbajo = Math.max(...ms.map((m) => m.marcoAbajo));
  const ojosIzq = Math.min(...ms.map((m) => m.ojosIzq));
  const ojosDer = Math.max(...ms.map((m) => m.ojosDer));
  const visibleAlto = Math.max(0, Math.min(ojosAbajo, marcoArriba) - Math.max(ojosArriba, 0)) / (ojosAbajo - ojosArriba);
  const visibleAncho = Math.max(0, Math.min(ojosDer, ancho) - Math.max(ojosIzq, 0)) / (ojosDer - ojosIzq);
  return { ojosArriba, ojosAbajo, ojosIzq, ojosDer, marcoArriba, marcoAbajo, visible: visibleAlto * visibleAncho, rad };
}

const APAISADO = 'Tablet_Conversar';
const RETRATO = 'Tablet_Conversar_Vertical';
const raton = (altoPx: number): ModoEncuadre => ({ escritorio: true, tactil: false, altoPx });
const tactil = (altoPx: number): ModoEncuadre => ({ escritorio: true, tactil: true, altoPx });
const vertical = (altoPx: number): ModoEncuadre => ({ escritorio: false, tactil: true, altoPx, vertical: true });
const movilApaisado = (altoPx: number): ModoEncuadre => ({ escritorio: false, tactil: true, altoPx });

describe('el fixture reproduce el banco del GLB (px medidos con todos los vértices)', () => {
  it.each([
    ['1440×900 a 56°', APAISADO, 1440, 900, 0.5824, 1.4819, 56, { ojosArriba: 110, ojosAbajo: 311, ojosIzq: 285, ojosDer: 1155, marcoArriba: 320, marcoAbajo: 879 }],
    ['1366×768 sin inclinar', APAISADO, 1366, 768, 0.4491, 1.3159, 0, { ojosArriba: -1149, ojosAbajo: -792, ojosIzq: 146, ojosDer: 1220, marcoArriba: 66, marcoAbajo: 606 }],
    ['375×812 a 41°', RETRATO, 375, 812, 0.4877, 2.1027, 41, { ojosArriba: 12, ojosAbajo: 161, ojosIzq: -81, ojosDer: 456, marcoArriba: 169, marcoAbajo: 692 }],
  ])('%s', (_n, clip, ancho, alto, y, distancia, grados, banco) => {
    // Instante central del clip (el banco mide en 0,5 de la duración).
    const pose = poses.filter((p) => p.clip === clip)[1]!;
    const m = medir(pose, ancho, alto, y, distancia, grados * GRADO);
    for (const k of Object.keys(banco) as (keyof Medida)[]) expect(Math.abs(m[k] - banco[k])).toBeLessThanOrEqual(2);
  });
});

describe('falla 4: los ojos se ven enteros sobre la tablet con el chat abierto', () => {
  it.each([
    ['1280×800 con ratón', APAISADO, 1280, 800, raton(800)],
    ['1440×900 con ratón', APAISADO, 1440, 900, raton(900)],
    ['1536×864 con ratón', APAISADO, 1536, 864, raton(864)],
    ['1600×900 con ratón', APAISADO, 1600, 900, raton(900)],
    ['1920×1080 con ratón', APAISADO, 1920, 1080, raton(1080)],
    ['2560×1600 con ratón', APAISADO, 2560, 1600, raton(1600)],
    ['1024×768 táctil', APAISADO, 1024, 768, tactil(768)],
    ['1280×800 táctil', APAISADO, 1280, 800, tactil(800)],
    ['1366×768 táctil', APAISADO, 1366, 768, tactil(768)],
    ['1366×1024 táctil', APAISADO, 1366, 1024, tactil(1024)],
    ['768×1024', RETRATO, 768, 1024, vertical(1024)],
    ['820×1180', RETRATO, 820, 1180, vertical(1180)],
    ['1024×1366', RETRATO, 1024, 1366, vertical(1366)],
  ])('cumple: %s', (_n, clip, ancho, alto, modo) => {
    const r = peorCaso(clip, ancho, alto, modo);
    // Con holgura: tres instantes por clip no son el peor fotograma; el muestreo denso se hace en el banco.
    expect(r.ojosArriba).toBeGreaterThanOrEqual(4);
    expect(r.marcoArriba - r.ojosAbajo).toBeGreaterThanOrEqual(4);
    // Y a lo ancho: la cabeza es más ancha que la tablet y en un teléfono en vertical los ojos se salían por los lados.
    expect(r.ojosIzq).toBeGreaterThanOrEqual(4);
    expect(ancho - r.ojosDer).toBeGreaterThanOrEqual(4);
    // El marco sigue entero dentro del lienzo.
    expect(r.marcoArriba).toBeGreaterThan(0);
    expect(r.marcoAbajo).toBeLessThan(alto);
  });

  // Teléfono en vertical: de alto los ojos caben enteros sobre el marco, pero la cabeza (≈ 540 px a 375 de ancho) es
  // más ancha que la pantalla y se salen por los lados. Alejar la cámara dejaría el chat en ≈ 170 px de ancho; el
  // arreglo es del modelo (ver docs/bot-ventas.md). Aquí se fija lo logrado para que no retroceda.
  it.each([
    ['360×800', 360, 800],
    ['375×812', 375, 812],
    ['390×844', 390, 844],
    ['414×896', 414, 896],
    ['430×932', 430, 932],
  ])('parcial por el ancho de la cabeza, entera de alto: %s', (_n, ancho, alto) => {
    const r = peorCaso(RETRATO, ancho, alto, vertical(alto));
    expect(r.ojosArriba).toBeGreaterThanOrEqual(4);
    expect(r.marcoArriba - r.ojosAbajo).toBeGreaterThanOrEqual(4);
    expect(r.visible).toBeGreaterThanOrEqual(0.69);
    expect(r.marcoArriba).toBeGreaterThan(0);
    expect(r.marcoAbajo).toBeLessThan(alto);
  });

  // Parciales: la geometría del GLB no da para más sin perder la falla 3 o la legibilidad del chat (ver docs/bot-ventas.md).
  it.each([
    ['1366×768 con ratón', APAISADO, 1366, 768, raton(768), 0.88],
    ['1440×760 con ratón', APAISADO, 1440, 760, raton(760), 0.84],
    ['1280×720 con ratón', APAISADO, 1280, 720, raton(720), 0.65],
    ['1366×650 con ratón', APAISADO, 1366, 650, raton(650), 0.33],
    ['1024×600 táctil', APAISADO, 1024, 600, tactil(600), 0.23],
    ['812×375 (móvil en horizontal)', APAISADO, 812, 375, movilApaisado(375), 0.24],
    ['932×430 (móvil en horizontal)', APAISADO, 932, 430, movilApaisado(430), 0.24],
    ['375×667', RETRATO, 375, 667, vertical(667), 0.16],
    ['320×568', RETRATO, 320, 568, vertical(568), 0.16],
  ])('parcial, sin retroceder: %s', (_n, clip, ancho, alto, modo, minimo) => {
    const r = peorCaso(clip, ancho, alto, modo);
    expect(r.visible).toBeGreaterThanOrEqual(minimo);
    expect(r.marcoArriba).toBeGreaterThan(0);
    expect(r.marcoAbajo).toBeLessThan(alto);
  });

  it('la inclinación no pasa del límite en que la cara cruza el bisel (57°) ni inclina hacia atrás', () => {
    for (const [a, modo] of [[1.6, raton(900)], [1.33, tactil(768)], [0.46, vertical(812)], [2.17, movilApaisado(375)], [0.46, {}]] as const) {
      const rad = cabeceoAsomar(a, modo);
      expect(rad).toBeGreaterThanOrEqual(0);
      expect(rad).toBeLessThanOrEqual(57 * GRADO);
    }
  });
});

describe('inclinarEnMundo', () => {
  it('con el padre sin girar equivale a girar sobre +X de mundo: la coronilla va hacia la cámara (+Z)', () => {
    const q = new Quaternion();
    inclinarEnMundo(q, new Quaternion(), 30 * GRADO);
    const coronilla = new Vector3(0, 1, 0).applyQuaternion(q);
    expect(coronilla.z).toBeCloseTo(Math.sin(30 * GRADO), 6);
    expect(coronilla.y).toBeCloseTo(Math.cos(30 * GRADO), 6);
  });

  it('con el padre girado el giro sigue siendo sobre +X de mundo', () => {
    const padre = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 0.7);
    const local = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.3);
    const antes = padre.clone().multiply(local);
    inclinarEnMundo(local, padre, 0.5);
    const despues = padre.clone().multiply(local);
    const esperado = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.5).multiply(antes);
    expect(despues.angleTo(esperado)).toBeLessThan(1e-6);
  });

  it('0 rad o un valor no finito no cambian nada', () => {
    const q = new Quaternion(0.1, 0.2, 0.3, 0.9).normalize();
    const copia = q.clone();
    inclinarEnMundo(q, new Quaternion(), 0);
    inclinarEnMundo(q, new Quaternion(), Number.NaN);
    expect(q.equals(copia)).toBe(true);
  });
});

