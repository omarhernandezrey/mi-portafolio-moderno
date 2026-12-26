/**
 * En el servidor no hay `window`: pedir la actualización no hace nada y no lanza.
 * Va en archivo propio porque necesita el entorno `node` (el de la prueba vecina es jsdom).
 */
import { pedirActualizarAvisos } from '@/lib/admin/avisosActualizar';

describe('pedirActualizarAvisos sin window', () => {
  it('no lanza', () => {
    expect(typeof window).toBe('undefined');
    expect(() => pedirActualizarAvisos()).not.toThrow();
  });
});
