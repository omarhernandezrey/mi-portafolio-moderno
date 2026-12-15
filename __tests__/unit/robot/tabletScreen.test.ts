import {
  ASPECTO_PANTALLA,
  ASPECTO_PANTALLA_VERTICAL,
  PANTALLA,
  aspectoCoherente,
  debeOcultarPantalla,
  esquinasLocales,
  orientacionDeBase,
  estaDeFrente,
  homografiaMatrix3d,
  ndcAPixeles,
  tamanoNatural,
  type Cuadrilatero,
} from '@/lib/robot/tabletScreen';

/** Aplica un matrix3d (columnas) a (u, v) como lo haría el navegador (z = 0, origen 0 0). */
function aplicar(css: string, u: number, v: number): [number, number] {
  const m = css.replace('matrix3d(', '').replace(')', '').split(',').map(Number);
  const x = m[0] * u + m[4] * v + m[12];
  const y = m[1] * u + m[5] * v + m[13];
  const w = m[3] * u + m[7] * v + m[15];
  return [x / w, y / w];
}

const W = 400;
const H = 247;
const TRAPECIO: Cuadrilatero = [
  { x: 100, y: 50 },
  { x: 460, y: 80 },
  { x: 430, y: 330 },
  { x: 120, y: 290 },
];

describe('tabletScreen', () => {
  it('la homografía lleva las 4 esquinas al cuadrilátero (caso proyectivo)', () => {
    const css = homografiaMatrix3d(W, H, TRAPECIO) as string;
    expect(css).toMatch(/^matrix3d\(/);
    const destino = [TRAPECIO[0], TRAPECIO[1], TRAPECIO[2], TRAPECIO[3]];
    [[0, 0], [W, 0], [W, H], [0, H]].forEach(([u, v], i) => {
      const [x, y] = aplicar(css, u, v);
      expect(x).toBeCloseTo(destino[i].x, 4);
      expect(y).toBeCloseTo(destino[i].y, 4);
    });
  });

  it('caso afín (paralelogramo) también mapea las esquinas', () => {
    const q: Cuadrilatero = [
      { x: 10, y: 10 },
      { x: 110, y: 20 },
      { x: 130, y: 90 },
      { x: 30, y: 80 },
    ];
    const css = homografiaMatrix3d(100, 50, q) as string;
    const [x, y] = aplicar(css, 100, 50);
    expect(x).toBeCloseTo(130, 6);
    expect(y).toBeCloseTo(90, 6);
  });

  it('devuelve null si es degenerada o no finita', () => {
    const colapsado: Cuadrilatero = [
      { x: 5, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 5 },
      { x: 5, y: 5 },
    ];
    expect(homografiaMatrix3d(W, H, colapsado)).toBeNull();
    expect(homografiaMatrix3d(0, H, TRAPECIO)).toBeNull();
    const nan: Cuadrilatero = [{ x: NaN, y: 0 }, TRAPECIO[1], TRAPECIO[2], TRAPECIO[3]];
    expect(homografiaMatrix3d(W, H, nan)).toBeNull();
  });

  it('detecta si el cuadrilátero está de frente o de espaldas', () => {
    expect(estaDeFrente(TRAPECIO)).toBe(true);
    const espejo: Cuadrilatero = [TRAPECIO[1], TRAPECIO[0], TRAPECIO[3], TRAPECIO[2]];
    expect(estaDeFrente(espejo)).toBe(false);
  });

  it('tamaño natural: ancho medio y alto con el aspecto de la pantalla', () => {
    const rect: Cuadrilatero = [
      { x: 0, y: 0 },
      { x: 320, y: 0 },
      { x: 320, y: 100 },
      { x: 0, y: 100 },
    ];
    const t = tamanoNatural(rect);
    expect(t.width).toBeCloseTo(320, 6);
    expect(t.height).toBeCloseTo(320 / ASPECTO_PANTALLA, 6);
  });

  it('esquinas locales en orden TL, TR, BR, BL sobre la superficie', () => {
    const [tl, tr, br, bl] = esquinasLocales();
    expect(tl[0]).toBeLessThan(0);
    expect(tl[1]).toBeGreaterThan(0);
    expect(tr[0]).toBeGreaterThan(0);
    expect(br[1]).toBeLessThan(0);
    expect(bl[0]).toBeLessThan(0);
    expect(tl[2]).toBe(PANTALLA.z);
    expect(tr[0] - tl[0]).toBeCloseTo(PANTALLA.width);
    expect(tl[1] - bl[1]).toBeCloseTo(PANTALLA.height);
  });

  it('retrato: aspecto invertido y esquinas rotadas (x = -v, y = u) del apaisado', () => {
    expect(ASPECTO_PANTALLA_VERTICAL).toBeCloseTo(PANTALLA.height / PANTALLA.width, 9);
    expect(ASPECTO_PANTALLA_VERTICAL).toBeCloseTo(0.5787, 3);
    const hx = PANTALLA.width / 2;
    const hy = PANTALLA.height / 2;
    expect(esquinasLocales(true)).toEqual([
      [-hx, -hy, PANTALLA.z],
      [-hx, hy, PANTALLA.z],
      [hx, hy, PANTALLA.z],
      [hx, -hy, PANTALLA.z],
    ]);
    expect(esquinasLocales(false)).toEqual(esquinasLocales());
  });

  it('retrato: tamaño natural más alto que ancho con el aspecto vertical', () => {
    const rect: Cuadrilatero = [
      { x: 0, y: 0 },
      { x: 330, y: 0 },
      { x: 330, y: 570 },
      { x: 0, y: 570 },
    ];
    const t = tamanoNatural(rect, true);
    expect(t.width).toBeCloseTo(330, 6);
    expect(t.height).toBeCloseTo(330 / ASPECTO_PANTALLA_VERTICAL, 6);
    expect(t.height).toBeGreaterThan(t.width);
    expect(tamanoNatural(rect).height).toBeLessThan(t.width);
  });

  it('aspectoCoherente: acepta el quad de su orientación y rechaza el de la otra o el cuadrado', () => {
    const rect = (w: number, h: number): Cuadrilatero => [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h },
    ];
    expect(aspectoCoherente(rect(400, 400 / ASPECTO_PANTALLA), false)).toBe(true);
    expect(aspectoCoherente(rect(300, 300 / ASPECTO_PANTALLA_VERTICAL), true)).toBe(true);
    // Perspectiva moderada (alto 14 % menor): sigue siendo coherente.
    expect(aspectoCoherente(rect(400, (400 / ASPECTO_PANTALLA) * 0.86), false)).toBe(true);
    // Pose a medio girar (casi cuadrada) o la orientación contraria: no.
    expect(aspectoCoherente(rect(300, 300), false)).toBe(false);
    expect(aspectoCoherente(rect(300, 300), true)).toBe(false);
    expect(aspectoCoherente(rect(400, 400 / ASPECTO_PANTALLA), true)).toBe(false);
    expect(aspectoCoherente(rect(300, 300 / ASPECTO_PANTALLA_VERTICAL), false)).toBe(false);
    expect(aspectoCoherente(rect(0, 0), false)).toBe(false);
  });

  it('orientacionDeBase: sale de la base realmente activa y conserva la previa en el resto', () => {
    expect(orientacionDeBase('Tablet_Conversar_Vertical', false)).toBe(true);
    expect(orientacionDeBase('Tablet_Presentar_Vertical', false)).toBe(true);
    expect(orientacionDeBase('Tablet_Retirar_Vertical', false)).toBe(true);
    expect(orientacionDeBase('Tablet_Conversar', true)).toBe(false);
    expect(orientacionDeBase('Tablet_Presentar', true)).toBe(false);
    expect(orientacionDeBase('Tablet_Retirar', true)).toBe(false);
    expect(orientacionDeBase('Tablet_Sostener', true)).toBe(true);
    expect(orientacionDeBase(null, false)).toBe(false);
  });

  it('NDC a píxeles: el centro cae en el medio y y crece hacia abajo', () => {
    expect(ndcAPixeles(0, 0, 200, 100)).toEqual({ x: 100, y: 50 });
    expect(ndcAPixeles(-1, 1, 200, 100)).toEqual({ x: 0, y: 0 });
    expect(ndcAPixeles(1, -1, 200, 100)).toEqual({ x: 200, y: 100 });
  });

  it('debeOcultarPantalla: un quad incoherente se oculta en cualquier orientación (también apaisado, sin girar)', () => {
    expect(debeOcultarPantalla(true)).toBe(false);
    // Volteo de Presentar en apaisado con el chat ya abierto (tras girar el aparato): antes se veía deformado.
    expect(debeOcultarPantalla(false)).toBe(true);
  });
});
