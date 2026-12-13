/** @jest-environment jsdom */
/**
 * El bloom parpadeaba en celulares (composer HalfFloat a pantalla completa sobre lienzo
 * transparente en GPU móvil). Solo se monta en un escritorio de verdad: ratón fino, sin pantalla
 * táctil y ancho de escritorio.
 */
import { render } from '@testing-library/react';

jest.mock('@react-three/fiber', () => ({
  useThree: (sel: (s: unknown) => unknown) => sel({ gl: { extensions: { has: () => true } } }),
}));
jest.mock('@react-three/postprocessing', () => ({
  EffectComposer: ({ children }: { children: React.ReactNode }) => <div data-testid="composer">{children}</div>,
  Bloom: () => null,
  ToneMapping: () => null,
}));
jest.mock('postprocessing', () => ({ ToneMappingMode: { ACES_FILMIC: 0 } }));

import { PostProceso } from '@/components/robot/PostProceso';

interface Equipo {
  /** Lo que responde `(pointer: coarse)`: algunos móviles (Samsung, con lápiz, «sitio de escritorio») dicen que no. */
  grueso?: boolean;
  /** `(hover: hover) and (pointer: fine)`. */
  ratonFino?: boolean;
  puntosTactiles?: number;
  ancho?: number;
}

function simularEquipo({ grueso = false, ratonFino = true, puntosTactiles = 0, ancho = 1440 }: Equipo) {
  window.matchMedia = jest.fn().mockImplementation((consulta: string) => ({
    matches:
      consulta === '(pointer: coarse)' || consulta === '(any-pointer: coarse)'
        ? grueso
        : consulta === '(hover: hover) and (pointer: fine)'
          ? ratonFino
          : false,
    media: consulta,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
  Object.defineProperty(window.navigator, 'maxTouchPoints', { value: puntosTactiles, configurable: true });
  Object.defineProperty(window, 'innerWidth', { value: ancho, configurable: true, writable: true });
}

describe('PostProceso', () => {
  it('en táctil no monta el composer (sin bloom en el celular)', () => {
    simularEquipo({ grueso: true, ratonFino: false, puntosTactiles: 5, ancho: 390 });
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).toBeNull();
  });

  it('un celular que dice tener puntero fino tampoco monta el composer', () => {
    simularEquipo({ grueso: false, ratonFino: true, puntosTactiles: 5, ancho: 412 });
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).toBeNull();
  });

  it('una pantalla estrecha no monta el composer aunque no sea táctil', () => {
    simularEquipo({ ancho: 800 });
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).toBeNull();
  });

  it('en escritorio con ratón monta el composer con bloom', () => {
    simularEquipo({});
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).not.toBeNull();
  });
});
