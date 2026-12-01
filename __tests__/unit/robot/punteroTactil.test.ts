/** En pantallas táctiles el modo escritorio (≥1024 px) no reduce la pantalla del chat. */
import { densidadDeEscritorio } from '@/components/robot/punteroTactil';

describe('densidadDeEscritorio', () => {
  it('con ratón en escritorio reduce la pantalla', () => {
    expect(densidadDeEscritorio(true, false)).toBe(true);
  });

  it('en pantalla táctil de escritorio (tablet en horizontal) va 1:1', () => {
    expect(densidadDeEscritorio(true, true)).toBe(false);
  });

  it('por debajo de escritorio nunca reduce la pantalla', () => {
    expect(densidadDeEscritorio(false, false)).toBe(false);
    expect(densidadDeEscritorio(false, true)).toBe(false);
  });
});
