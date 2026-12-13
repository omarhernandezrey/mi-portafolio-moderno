import { necesitaDesafioMfa, recibeEventosEnVivo } from '@/lib/admin/mfa';

describe('necesitaDesafioMfa', () => {
  it('sin ningún factor enrolado (todo en aal1), no exige nada', () => {
    expect(necesitaDesafioMfa({ currentLevel: 'aal1', nextLevel: 'aal1' })).toBe(false);
  });

  it('con un factor verificado y la sesión sin completar el desafío, lo exige', () => {
    expect(necesitaDesafioMfa({ currentLevel: 'aal1', nextLevel: 'aal2' })).toBe(true);
  });

  it('con el desafío ya completado en esta sesión, no lo vuelve a pedir', () => {
    expect(necesitaDesafioMfa({ currentLevel: 'aal2', nextLevel: 'aal2' })).toBe(false);
  });

  it('con currentLevel null (sin sesión resuelta aún), no revienta', () => {
    expect(necesitaDesafioMfa({ currentLevel: null, nextLevel: 'aal2' })).toBe(true);
    expect(necesitaDesafioMfa({ currentLevel: null, nextLevel: null })).toBe(false);
  });
});

describe('recibeEventosEnVivo (espejo de private.bot_puede_leer)', () => {
  it('assistant recibe eventos con cualquier nivel', () => {
    expect(recibeEventosEnVivo('assistant', 'aal1')).toBe(true);
  });
  it('owner solo con aal2', () => {
    expect(recibeEventosEnVivo('owner', 'aal2')).toBe(true);
    expect(recibeEventosEnVivo('owner', 'aal1')).toBe(false);
    expect(recibeEventosEnVivo('owner', null)).toBe(false);
  });
  it('viewer y sin rol: nunca', () => {
    expect(recibeEventosEnVivo('viewer', 'aal2')).toBe(false);
    expect(recibeEventosEnVivo(null, 'aal2')).toBe(false);
  });
});
