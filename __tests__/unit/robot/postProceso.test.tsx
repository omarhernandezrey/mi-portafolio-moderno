/** @jest-environment jsdom */
/**
 * El bloom parpadeaba en celulares (composer HalfFloat a pantalla completa sobre lienzo
 * transparente en GPU móvil). En táctil no se monta el postproceso; en escritorio sí.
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

function simularPuntero(grueso: boolean) {
  window.matchMedia = jest.fn().mockImplementation((consulta: string) => ({
    matches: consulta === '(pointer: coarse)' ? grueso : false,
    media: consulta,
    addEventListener: jest.fn(),
    removeEventListener: jest.fn(),
  }));
}

describe('PostProceso', () => {
  it('en táctil no monta el composer (sin bloom en el celular)', () => {
    simularPuntero(true);
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).toBeNull();
  });

  it('con ratón monta el composer con bloom', () => {
    simularPuntero(false);
    const { queryByTestId } = render(<PostProceso />);
    expect(queryByTestId('composer')).not.toBeNull();
  });
});
