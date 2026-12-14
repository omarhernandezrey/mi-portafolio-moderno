/**
 * Encuadre de primer plano (tablet + cara): la pantalla de la tablet debe caber entera en el
 * plano de la tablet con cualquier proporción de lienzo, también en apaisados bajos (móvil en
 * horizontal o escritorio con zoom alto del navegador).
 */
jest.mock('@react-three/fiber', () => ({ Canvas: () => null, useFrame: () => undefined, useThree: () => undefined }));
jest.mock('@react-three/drei', () => ({ Environment: () => null, Lightformer: () => null }));
jest.mock('@/components/robot/RobotModel', () => ({ RobotModel: () => null }));
jest.mock('@/components/robot/TabletScreenAnchor', () => ({ TabletScreenAnchor: () => null }));

import { primerPlano } from '@/components/robot/RobotScene';

const FOV = 30;
const PLANO_Z = 0.35;
/** Pantalla de la tablet medida en Tablet_Conversar (m). */
const TABLET = { ancho: 0.549, abajo: 0.3, arriba: 0.637 };

function visible(aspecto: number, escritorio = false, tactil = false, altoPx?: number) {
  const { y, distancia } = primerPlano(aspecto, FOV, { escritorio, tactil, altoPx });
  const medioAlto = (distancia - PLANO_Z) * Math.tan(((FOV * Math.PI) / 180) / 2);
  return { abajo: y - medioAlto, arriba: y + medioAlto, ancho: 2 * medioAlto * aspecto };
}

describe('primerPlano', () => {
  it.each([
    ['móvil vertical', 0.46],
    ['tablet vertical', 0.75],
    ['móvil en horizontal', 812 / 375],
    ['escritorio con zoom 175 %', 878 / 409],
  ])('la tablet cabe entera (%s)', (_nombre, aspecto) => {
    const v = visible(aspecto);
    expect(v.ancho).toBeGreaterThanOrEqual(TABLET.ancho);
    expect(v.abajo).toBeLessThanOrEqual(TABLET.abajo);
    expect(v.arriba).toBeGreaterThanOrEqual(TABLET.arriba);
  });

  it.each([
    ['375×667', 375 / 667],
    ['375×812', 375 / 812],
  ])('en móvil vertical la pantalla ocupa al menos el 85 %% del ancho (%s)', (_nombre, aspecto) => {
    expect(TABLET.ancho / visible(aspecto).ancho).toBeGreaterThanOrEqual(0.85);
  });

  it.each([
    ['375×667 (barras del navegador)', 375 / 667],
    ['390×664 (iPhone con barras)', 390 / 664],
    ['412×780 (Android con barras)', 412 / 780],
    ['375×812', 375 / 812],
  ])('en móvil vertical la pantalla de la tablet deja aire abajo para la barra del sistema (%s)', (_nombre, aspecto) => {
    const v = visible(aspecto);
    // El borde inferior de la pantalla de la tablet (y el campo de texto) queda al menos al 16 %
    // del alto por encima del borde del lienzo (el marco, ~7 %): la barra de gestos y la barra
    // inferior del navegador no lo tapan.
    expect((TABLET.abajo - v.abajo) / (v.arriba - v.abajo)).toBeGreaterThanOrEqual(0.16);
    expect(v.arriba).toBeGreaterThanOrEqual(TABLET.arriba);
  });

  it('en tablet vertical no se acerca la cámara: se mantiene el encuadre con la cara', () => {
    expect(visible(768 / 1024).ancho).toBeCloseTo(0.72, 2);
  });

  it.each([
    ['1024×600', 1024 / 600, 0.75],
    ['1024×768', 1024 / 768, 0.6],
  ])('en tablet táctil en horizontal (%s) la pantalla llena buena parte del alto', (_nombre, aspecto, minimo) => {
    const v = visible(aspecto, true, true, Math.round(1024 / aspecto));
    expect((TABLET.arriba - TABLET.abajo) / (v.arriba - v.abajo)).toBeGreaterThanOrEqual(minimo);
    // Misma base que el escritorio con ratón: en esa pose la tablet queda más abajo.
    expect(v.abajo).toBeCloseTo(visible(aspecto, true).abajo, 5);
  });

  it.each([
    ['1366×1024', 1366, 1024],
    ['1366×768', 1366, 768],
  ])('en tablet táctil grande (%s) la pantalla no pasa de 780 px de ancho', (_nombre, anchoPx, altoPx) => {
    const v = visible(anchoPx / altoPx, true, true, altoPx);
    expect((TABLET.ancho / v.ancho) * anchoPx).toBeLessThanOrEqual(780.5);
    expect(v.abajo).toBeCloseTo(visible(anchoPx / altoPx, true).abajo, 5);
  });

  it.each([
    ['1366×650', 1366, 650],
    ['1280×720', 1280, 720],
    ['1440×760', 1440, 760],
  ])('en escritorio bajo con ratón (%s) la pantalla mide al menos 300 px de alto', (_nombre, anchoPx, altoPx) => {
    const v = visible(anchoPx / altoPx, true, false, altoPx);
    expect(((TABLET.arriba - TABLET.abajo) / (v.arriba - v.abajo)) * altoPx).toBeGreaterThanOrEqual(299.5);
    expect(v.abajo).toBeLessThanOrEqual(TABLET.abajo);
    expect(v.ancho).toBeGreaterThanOrEqual(TABLET.ancho);
  });

  it('en escritorio alto con ratón (1920×1080) el encuadre no cambia', () => {
    const v = visible(1920 / 1080, true, false, 1080);
    const sinAlto = visible(1920 / 1080, true);
    expect(v.arriba).toBeCloseTo(sinAlto.arriba, 5);
    expect(v.abajo).toBeCloseTo(sinAlto.abajo, 5);
  });

  it('en escritorio la tablet cabe entera con el encuadre por alto', () => {
    const v = visible(1229 / 577, true);
    expect(v.abajo).toBeLessThanOrEqual(TABLET.abajo);
    expect(v.arriba).toBeGreaterThanOrEqual(TABLET.arriba);
    expect(v.ancho).toBeGreaterThanOrEqual(TABLET.ancho);
  });

  describe('tablet en retrato (móvil o tablet en vertical)', () => {
    /** Pantalla en retrato medida en Tablet_Conversar_Vertical (m): 0.288 x 0.498, Y 0.2085 -> 0.7065, plano z 0.41. */
    const RETRATO = { ancho: 0.288, abajo: 0.2085, arriba: 0.7065, planoZ: 0.41 };
    function visibleV(aspecto: number) {
      const { y, distancia } = primerPlano(aspecto, FOV, { escritorio: false, tactil: false, vertical: true });
      const medioAlto = (distancia - RETRATO.planoZ) * Math.tan(((FOV * Math.PI) / 180) / 2);
      return { abajo: y - medioAlto, arriba: y + medioAlto, ancho: 2 * medioAlto * aspecto };
    }

    it('375×812: la pantalla ocupa entre el 88 % y el 92 % del ancho', () => {
      const frac = RETRATO.ancho / visibleV(375 / 812).ancho;
      expect(frac).toBeGreaterThanOrEqual(0.88);
      expect(frac).toBeLessThanOrEqual(0.92);
    });

    it.each([
      ['375×667', 375 / 667],
      ['390×664', 390 / 664],
      ['412×780', 412 / 780],
      ['375×812', 375 / 812],
      ['768×1024', 768 / 1024],
    ])('la pantalla cabe entera y deja aire abajo (%s)', (_n, aspecto) => {
      const v = visibleV(aspecto);
      const alto = v.arriba - v.abajo;
      expect(v.abajo).toBeLessThanOrEqual(RETRATO.abajo);
      expect(v.arriba).toBeGreaterThanOrEqual(RETRATO.arriba);
      expect(v.ancho).toBeGreaterThanOrEqual(RETRATO.ancho);
      expect((RETRATO.abajo - v.abajo) / alto).toBeGreaterThanOrEqual(0.14 - 1e-9);
    });

    it('en teléfonos de poca altura (375×667) sigue ocupando al menos el 84 % del ancho', () => {
      expect(RETRATO.ancho / visibleV(375 / 667).ancho).toBeGreaterThanOrEqual(0.84);
    });

    it('vertical no cambia nada en escritorio ni sin la opción', () => {
      const base = primerPlano(0.46, FOV, {});
      expect(primerPlano(0.46, FOV, { vertical: false })).toEqual(base);
      expect(primerPlano(1.8, FOV, { escritorio: true, vertical: true })).toEqual(primerPlano(1.8, FOV, { escritorio: true }));
    });
  });
});
