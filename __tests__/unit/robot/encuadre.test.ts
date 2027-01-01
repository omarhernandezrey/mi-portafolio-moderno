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
import { chatCentrado, chatVertical } from '@/lib/robot/companion/elegirPosicion';

const FOV = 30;
const PLANO_Z = 0.35;
/** Pantalla de la tablet medida en Tablet_Conversar (m). */
const TABLET = { ancho: 0.549, abajo: 0.3, arriba: 0.637 };

function visible(aspecto: number, escritorio = false, tactil = false, altoPx?: number) {
  const { y, distancia } = primerPlano(aspecto, FOV, { escritorio, tactil, altoPx });
  const medioAlto = (distancia - PLANO_Z) * Math.tan(((FOV * Math.PI) / 180) / 2);
  return { abajo: y - medioAlto, arriba: y + medioAlto, ancho: 2 * medioAlto * aspecto };
}

/** Marco de la tablet apaisada en Tablet_Conversar (m), más cercano que la pantalla. */
const MARCO = { abajo: 0.309, arriba: 0.674, z: 0.419 };
/** Aire (fracción del alto del lienzo, a la profundidad del marco) bajo y sobre el marco, en escritorio. */
function aireMarco(aspecto: number, tactil: boolean, altoPx?: number) {
  const { y, distancia } = primerPlano(aspecto, FOV, { escritorio: true, tactil, altoPx });
  const medio = (distancia - MARCO.z) * Math.tan(((FOV * Math.PI) / 180) / 2);
  return { abajo: (MARCO.abajo - (y - medio)) / (2 * medio), arriba: (y + medio - MARCO.arriba) / (2 * medio) };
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
    ['1024×600', 1024 / 600, 0.75, true],
    ['1024×768', 1024 / 768, 0.6, false],
  ])('en tablet táctil en horizontal (%s) la pantalla llena buena parte del alto', (_nombre, aspecto, minimo, sube) => {
    const v = visible(aspecto, true, true, Math.round(1024 / aspecto));
    expect((TABLET.arriba - TABLET.abajo) / (v.arriba - v.abajo)).toBeGreaterThanOrEqual(minimo);
    // Falla 4: el marco se apoya a un 1,5 % del borde inferior y encima queda sitio para la cara; si con ese aire no
    // cabría entero (1024×600), manda el aire de arriba y el de abajo se reduce sin perder el canto.
    const aire = aireMarco(aspecto, true, Math.round(1024 / aspecto));
    if (sube) {
      expect(aire.arriba).toBeGreaterThanOrEqual(0.032 - 1e-9);
      expect(aire.abajo).toBeGreaterThan(0);
    } else expect(aire.abajo).toBeCloseTo(0.015, 6);
  });

  it.each([
    ['1366×1024', 1366, 1024],
    ['1366×768', 1366, 768],
  ])('en tablet táctil grande (%s) la pantalla no pasa de 780 px de ancho', (_nombre, anchoPx, altoPx) => {
    const v = visible(anchoPx / altoPx, true, true, altoPx);
    expect((TABLET.ancho / v.ancho) * anchoPx).toBeLessThanOrEqual(780.5);
    expect(aireMarco(anchoPx / altoPx, true, altoPx).abajo).toBeCloseTo(0.015, 6);
  });

  /*
   * Falla 3: en escritorio con ratón la conversación visible debe medir ≥320 px. Medido en producción (1366×768 y
   * 1920×1080): el diálogo ocupa 0,848 del alto del plano de la pantalla (perspectiva de la tablet inclinada) y la
   * cabecera, el aviso y el formulario suman 90 px fijos, porque la densidad del texto no cambia con el zoom.
   */
  const DIALOGO_POR_PLANO = 0.848;
  const CROMO_PX = 90;
  it.each([
    ['1366×768', 1366, 768],
    ['1440×900', 1440, 900],
    ['1920×1080', 1920, 1080],
    ['1366×650', 1366, 650],
    ['1280×720', 1280, 720],
    ['1440×760', 1440, 760],
  ])('en escritorio con ratón (%s) la conversación visible mide al menos 320 px y el marco cabe entero', (_nombre, anchoPx, altoPx) => {
    const v = visible(anchoPx / altoPx, true, false, altoPx);
    const plano = ((TABLET.arriba - TABLET.abajo) / (v.arriba - v.abajo)) * altoPx;
    expect(plano * DIALOGO_POR_PLANO - CROMO_PX).toBeGreaterThanOrEqual(320);
    expect(v.ancho).toBeGreaterThanOrEqual(TABLET.ancho);
    const { y, distancia } = primerPlano(anchoPx / altoPx, FOV, { escritorio: true, tactil: false, altoPx });
    const medioMarco = (distancia - MARCO.z) * Math.tan(((FOV * Math.PI) / 180) / 2);
    expect(y + medioMarco).toBeGreaterThanOrEqual(MARCO.arriba);
    expect(y - medioMarco).toBeLessThanOrEqual(MARCO.abajo);
  });

  it('en escritorio muy alto con ratón (2560×1600) el encuadre no cambia: se ve la cara', () => {
    const v = visible(2560 / 1600, true, false, 1600);
    const sinAlto = visible(2560 / 1600, true);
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
    /** Pantalla útil en retrato medida en Tablet_Conversar_Vertical (v13, m): 0.2884 de ancho, Y 0.209 -> 0.707, plano z 0.4005. */
    const RETRATO = { ancho: 0.2884, abajo: 0.209, arriba: 0.707, planoZ: 0.4005 };
    function visibleV(aspecto: number) {
      const { y, distancia } = primerPlano(aspecto, FOV, { escritorio: false, tactil: false, vertical: true });
      const medioAlto = (distancia - RETRATO.planoZ) * Math.tan(((FOV * Math.PI) / 180) / 2);
      return { abajo: y - medioAlto, arriba: y + medioAlto, ancho: 2 * medioAlto * aspecto };
    }

    it('375×812: la pantalla ocupa entre el 66 % y el 72 % del ancho (el marco, ~92 %)', () => {
      const frac = RETRATO.ancho / visibleV(375 / 812).ancho;
      expect(frac).toBeGreaterThanOrEqual(0.66);
      expect(frac).toBeLessThanOrEqual(0.72);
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

    it('en teléfonos de poca altura (375×667) la pantalla ocupa al menos el 65 % del ancho', () => {
      expect(RETRATO.ancho / visibleV(375 / 667).ancho).toBeGreaterThanOrEqual(0.65);
    });

    it('vertical no cambia nada en escritorio ni sin la opción', () => {
      const base = primerPlano(0.46, FOV, {});
      expect(primerPlano(0.46, FOV, { vertical: false })).toEqual(base);
      expect(primerPlano(1.8, FOV, { escritorio: true, vertical: true })).toEqual(primerPlano(1.8, FOV, { escritorio: true }));
    });
  });

  describe('marco completo de la tablet en el móvil (GLB v13)', () => {
    /** Marco (carcasa) medido en Blender, coordenadas glTF Y-up. */
    const MARCO_RETRATO = { x0: -0.189, x1: 0.191, y0: 0.164, y1: 0.752, z: 0.425 };
    const MARCO_APAISADO = { x0: -0.294, x1: 0.294, y0: 0.309, y1: 0.674, z: 0.419 };
    const MARGEN_MIN = 0.03;

    /** Margen (fracción del lienzo) del marco proyectado con la cámara perspectiva del encuadre. */
    function margenes(ancho: number, alto: number) {
      const escritorio = chatCentrado(ancho);
      const vertical = chatVertical(ancho, alto);
      const aspecto = ancho / alto;
      const { y, distancia } = primerPlano(aspecto, FOV, { escritorio, tactil: true, altoPx: alto, vertical });
      const m = vertical && !escritorio ? MARCO_RETRATO : MARCO_APAISADO;
      const medioAlto = (distancia - m.z) * Math.tan(((FOV * Math.PI) / 180) / 2);
      const medioAncho = medioAlto * aspecto;
      return {
        izquierda: (1 + m.x0 / medioAncho) / 2,
        derecha: (1 - m.x1 / medioAncho) / 2,
        abajo: (m.y0 - (y - medioAlto)) / (2 * medioAlto),
        arriba: (y + medioAlto - m.y1) / (2 * medioAlto),
        ancho: (m.x1 - m.x0) / (2 * medioAncho),
      };
    }

    it.each([
      ['375×812', 375, 812],
      ['375×667', 375, 667],
      ['390×844', 390, 844],
      ['812×375', 812, 375],
      ['667×375', 667, 375],
      ['768×1024', 768, 1024],
      ['1280×720 táctil', 1280, 720],
      ['1180×820 táctil', 1180, 820],
      ['1024×768 táctil', 1024, 768],
      ['1366×1024 táctil', 1366, 1024],
      ['1920×1080 táctil', 1920, 1080],
      ['1024×1366 táctil', 1024, 1366],
    ])('el marco cabe con al menos 3 %% de margen por lado (%s)', (_n, w, h) => {
      const m = margenes(w, h);
      // Falla 4: en escritorio el marco baja hasta un 1,5 % del borde inferior para que la cara asome encima.
      const minimoAbajo = chatCentrado(w) ? 0.015 : MARGEN_MIN;
      for (const lado of ['izquierda', 'derecha', 'abajo', 'arriba'] as const) {
        expect(m[lado]).toBeGreaterThanOrEqual((lado === 'abajo' ? minimoAbajo : MARGEN_MIN) - 1e-9);
      }
    });

    it.each([
      ['375×812', 375, 812],
      ['390×844', 390, 844],
    ])('en retrato el ancho del marco no pasa del 92 %% del lienzo (%s)', (_n, w, h) => {
      expect(margenes(w, h).ancho).toBeLessThanOrEqual(0.92 + 1e-9);
    });

    // Fijados de nuevo con la falla 4: la vista sube hasta dejar el marco a un 1,5 % del borde inferior; la distancia
    // (y con ella la falla 3 y el ancho de la pantalla táctil) no cambia.
    it('escritorio y tablet táctil horizontal: valores fijados', () => {
      const alto = (a: number, b: number, o: object) => primerPlano(a / b, FOV, o);
      const casos: [number, number, object, number, number][] = [
        [1440, 900, { escritorio: true, tactil: false, altoPx: 900 }, 0.58526716, 1.48193101],
        [1920, 1080, { escritorio: true, tactil: false, altoPx: 1080 }, 0.64410736, 1.70831721],
        [1366, 650, { escritorio: true, tactil: false, altoPx: 650 }, 0.50354466, 1.16750573],
        [1024, 768, { escritorio: true, tactil: true, altoPx: 768 }, 0.55323478, 1.35868721],
        [1366, 1024, { escritorio: true, tactil: true, altoPx: 1024 }, 0.64062431, 1.69491628],
      ];
      for (const [w, h, modo, y, d] of casos) {
        const r = alto(w, h, modo);
        expect(r.y).toBeCloseTo(y, 6);
        expect(r.distancia).toBeCloseTo(d, 6);
      }
    });
  });
});
