/**
 * @jest-environment jsdom
 */

/**
 * Vigilia en reposo (falla 8): el contenido se mueve sin scroll ni resize (`.scroll-reveal` sube 24 px durante
 * 0,6 s; `StatCounter` crece 1,4 s), así que el robot posado vuelve a comprobar cada cierto tiempo que no tapa nada.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { INTERVALO_VIGILIA, vigilarReposo } from '@/components/robot/companion/vigilante';

function fijarOculto(oculto: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => oculto });
}

beforeEach(() => {
  jest.useFakeTimers();
  fijarOculto(false);
});

afterEach(() => {
  jest.useRealTimers();
});

describe('vigilarReposo', () => {
  it('con el robot quieto, comprueba una vez por intervalo', () => {
    const comprobar = jest.fn();
    const parar = vigilarReposo({ quieto: () => true, comprobar });
    jest.advanceTimersByTime(INTERVALO_VIGILIA - 1);
    expect(comprobar).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    expect(comprobar).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(INTERVALO_VIGILIA * 3);
    expect(comprobar).toHaveBeenCalledTimes(4);
    parar();
  });

  it('no comprueba en vuelo, con la tablet fuera ni con la pestaña oculta', () => {
    const comprobar = jest.fn();
    let quieto = false;
    const parar = vigilarReposo({ quieto: () => quieto, comprobar });
    jest.advanceTimersByTime(INTERVALO_VIGILIA * 2);
    expect(comprobar).not.toHaveBeenCalled();
    quieto = true;
    fijarOculto(true);
    jest.advanceTimersByTime(INTERVALO_VIGILIA * 2);
    expect(comprobar).not.toHaveBeenCalled();
    fijarOculto(false);
    jest.advanceTimersByTime(INTERVALO_VIGILIA);
    expect(comprobar).toHaveBeenCalledTimes(1);
    parar();
  });

  it('al pararla deja de comprobar', () => {
    const comprobar = jest.fn();
    const parar = vigilarReposo({ quieto: () => true, comprobar, intervalo: 500 });
    jest.advanceTimersByTime(500);
    parar();
    jest.advanceTimersByTime(5000);
    expect(comprobar).toHaveBeenCalledTimes(1);
  });

  it('el intervalo es menor que lo que tarda en asentarse el contenido animado más lento (1,4 s)', () => {
    expect(INTERVALO_VIGILIA).toBeGreaterThan(0);
    expect(INTERVALO_VIGILIA).toBeLessThanOrEqual(1400);
  });
});

describe('RobotCompanion usa la vigilia', () => {
  // Montar RobotCompanion exige WebGL (ver companionTransporte.test.ts): se comprueba el código fuente.
  const fuente = readFileSync(join(process.cwd(), 'src/components/robot/companion/RobotCompanion.tsx'), 'utf8');

  it('vigila en reposo con recolocar, solo posado y sin tablet', () => {
    expect(fuente).toMatch(/import \{ vigilarReposo \} from '\.\/vigilante'/);
    expect(fuente).toMatch(/vigilarReposo\(\{[\s\S]*?comprobar: recolocar[\s\S]*?\}\)/);
    const quieto = fuente.match(/quieto: \(\) =>([^\n]+)/)?.[1] ?? '';
    expect(quieto).toMatch(/rafRef\.current === null/);
    expect(quieto).toMatch(/!expandidoRef\.current/);
    expect(quieto).toMatch(/!abrirAlLlegarRef\.current/);
  });
});
