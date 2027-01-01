/**
 * F3: al llegar una respuesta, el historial se coloca en el INICIO del mensaje nuevo y se queda ahí mientras
 * llegan los tokens y las tarjetas. Antes bajaba al final en cada token y el visitante leía la respuesta
 * desde su último renglón.
 */
import { decidirDesplazamiento, MARGEN_ANCLA, posicionAncla } from '@/lib/robot/chat/desplazamiento';

const u = (id: string) => ({ id, rol: 'usuario' as const });
const a = (id: string) => ({ id, rol: 'asistente' as const });

describe('decidirDesplazamiento', () => {
  it('sin conversación el saludo se lee desde arriba', () => {
    expect(decidirDesplazamiento([], null)).toEqual({ tipo: 'inicio' });
  });

  it('tras un mensaje del visitante va al final: se ve la pregunta y el «Pensando…»', () => {
    expect(decidirDesplazamiento([u('u1')], null)).toEqual({ tipo: 'final' });
    expect(decidirDesplazamiento([u('u1'), a('a1'), u('u2')], 'a1')).toEqual({ tipo: 'final' });
  });

  it('una respuesta nueva se ancla una sola vez', () => {
    expect(decidirDesplazamiento([u('u1'), a('a1')], null)).toEqual({ tipo: 'mensaje', id: 'a1' });
    expect(decidirDesplazamiento([u('u1'), a('a1')], 'a1')).toEqual({ tipo: 'quieto' });
  });

  it('la siguiente respuesta vuelve a anclarse', () => {
    expect(decidirDesplazamiento([u('u1'), a('a1'), u('u2'), a('a2')], 'a1')).toEqual({ tipo: 'mensaje', id: 'a2' });
  });
});

describe('posicionAncla', () => {
  it('deja el inicio del mensaje arriba, con el margen del historial', () => {
    expect(posicionAncla(400, 2000, 300)).toBe(400 - MARGEN_ANCLA);
  });

  it('no pasa del final ni del principio', () => {
    expect(posicionAncla(1900, 2000, 300)).toBe(1700);
    expect(posicionAncla(2, 2000, 300)).toBe(0);
    expect(posicionAncla(50, 100, 300)).toBe(0);
  });
});
