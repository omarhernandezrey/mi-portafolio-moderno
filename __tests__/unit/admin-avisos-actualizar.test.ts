/** @jest-environment jsdom */
import { EVENTO_ACTUALIZAR_AVISOS, pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

describe('pedirActualizarAvisos', () => {
  it('despacha el evento en window', () => {
    const oyente = jest.fn();
    window.addEventListener(EVENTO_ACTUALIZAR_AVISOS, oyente);
    pedirActualizarAvisos();
    window.removeEventListener(EVENTO_ACTUALIZAR_AVISOS, oyente);
    expect(oyente).toHaveBeenCalledTimes(1);
  });

  it('usa el nombre de evento acordado', () => {
    expect(EVENTO_ACTUALIZAR_AVISOS).toBe('admin:avisos-actualizar');
  });
});
