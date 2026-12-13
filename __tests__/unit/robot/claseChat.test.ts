import { CLASE_LIENZO_EXPANDIDO, CLASE_VELO } from '@/components/robot/companion/claseChat';

/**
 * Con el chat abierto, la página se ve detrás atenuada y desenfocada en todos los anchos
 * (escritorio, tablet y celular), no un fondo sólido solo en pantallas pequeñas.
 */
describe('fondo del chat abierto', () => {
  it('el velo se muestra en cualquier ancho', () => {
    expect(CLASE_VELO.split(/\s+/)).not.toContain('hidden');
    expect(CLASE_VELO).not.toMatch(/(^|\s)(sm|md|lg|xl):block/);
    expect(CLASE_VELO).toMatch(/backdrop-blur/);
    expect(CLASE_VELO).toMatch(/bg-secondary-bg\/\d+/);
  });

  it('el lienzo expandido es transparente en cualquier ancho', () => {
    const clases = CLASE_LIENZO_EXPANDIDO.split(/\s+/);
    expect(clases).toContain('bg-transparent');
    expect(clases.some((c) => /^(\w+:)?bg-secondary-bg$/.test(c))).toBe(false);
  });
});
