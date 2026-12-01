import { chatInicial, chatReducer, type ChatAction, type ChatState } from '@/lib/robot/chat/chatReducer';

const aplicar = (...acs: ChatAction[]): ChatState => acs.reduce(chatReducer, chatInicial());
const enviar = (texto = 'hola', n = 1): ChatAction => ({ tipo: 'enviar', texto, idUsuario: `u${n}`, idAsistente: `a${n}` });

describe('chatReducer', () => {
  it('enviar añade el mensaje del usuario y pasa a pensando', () => {
    const s = aplicar(enviar());
    expect(s.estado).toBe('pensando');
    expect(s.mensajes).toEqual([{ id: 'u1', rol: 'usuario', texto: 'hola', estado: 'ok' }]);
  });

  it('el primer token crea el mensaje del asistente y pasa a respondiendo; los siguientes acumulan', () => {
    const s = aplicar(enviar(), { tipo: 'token', texto: 'Ho' }, { tipo: 'token', texto: 'la' });
    expect(s.estado).toBe('respondiendo');
    expect(s.mensajes[1]).toEqual({ id: 'a1', rol: 'asistente', texto: 'Hola', estado: 'ok' });
  });

  it('terminado vuelve a inactivo; sin tokens es un error "vacio"', () => {
    expect(aplicar(enviar(), { tipo: 'token', texto: 'x' }, { tipo: 'terminado' }).estado).toBe('inactivo');
    const v = aplicar(enviar(), { tipo: 'terminado' });
    expect([v.estado, v.error]).toEqual(['error', 'vacio']);
  });

  it('error con respuesta parcial la conserva marcada como error', () => {
    const s = aplicar(enviar(), { tipo: 'token', texto: 'par' }, { tipo: 'error', codigo: 'red' });
    expect([s.estado, s.error]).toEqual(['error', 'red']);
    expect(s.mensajes[1]).toMatchObject({ texto: 'par', estado: 'error' });
  });

  it('error sin tokens no crea mensaje del asistente', () => {
    const s = aplicar(enviar(), { tipo: 'error', codigo: 'timeout' });
    expect(s.mensajes).toHaveLength(1);
    expect(s.error).toBe('timeout');
  });

  it('cancelar: pensando deja solo el usuario; respondiendo marca la parcial como cancelada', () => {
    expect(aplicar(enviar(), { tipo: 'cancelar' })).toMatchObject({ estado: 'inactivo', idActual: null });
    const s = aplicar(enviar(), { tipo: 'token', texto: 'a' }, { tipo: 'cancelar' });
    expect(s.estado).toBe('inactivo');
    expect(s.mensajes[1]!.estado).toBe('cancelado');
  });

  it('reintentar descarta la respuesta fallida y repite sin duplicar al usuario', () => {
    const e = aplicar(enviar(), { tipo: 'token', texto: 'par' }, { tipo: 'error', codigo: 'red' });
    const r = chatReducer(e, { tipo: 'reintentar', idAsistente: 'a2' });
    expect([r.estado, r.error, r.idActual]).toEqual(['pensando', null, 'a2']);
    expect(r.mensajes.map((m) => m.id)).toEqual(['u1']);
    const ok = [{ tipo: 'token', texto: 'bien' }, { tipo: 'terminado' }] as const;
    const fin = ok.reduce<ChatState>(chatReducer, r);
    expect(fin.mensajes.map((m) => [m.id, m.texto, m.estado])).toEqual([
      ['u1', 'hola', 'ok'],
      ['a2', 'bien', 'ok'],
    ]);
  });

  it('reintentar solo vale en estado error', () => {
    const s = aplicar(enviar(), { tipo: 'token', texto: 'a' }, { tipo: 'terminado' });
    expect(chatReducer(s, { tipo: 'reintentar', idAsistente: 'x' })).toBe(s);
  });

  it('no se puede enviar mientras piensa o responde, pero sí tras un error', () => {
    const p = aplicar(enviar());
    expect(chatReducer(p, enviar('otro', 2))).toBe(p);
    const e = aplicar(enviar(), { tipo: 'error', codigo: 'red' });
    expect(chatReducer(e, enviar('otro', 2)).mensajes).toHaveLength(2);
  });

  it('tokens, terminado, error y cancelar fuera de una respuesta se ignoran', () => {
    const s = chatInicial();
    for (const a of [{ tipo: 'token', texto: 'x' }, { tipo: 'terminado' }, { tipo: 'error', codigo: 'red' }, { tipo: 'cancelar' }] as const) {
      expect(chatReducer(s, a)).toBe(s);
    }
  });

  it('hidratar solo sobre un chat vacío; limpiar lo borra todo', () => {
    const msgs = [{ id: 'z', rol: 'usuario', texto: 'hi', estado: 'ok' }] as const;
    const h = chatReducer(chatInicial(), { tipo: 'hidratar', mensajes: msgs });
    expect(h.mensajes).toHaveLength(1);
    expect(chatReducer(h, { tipo: 'hidratar', mensajes: [] })).toBe(h);
    expect(chatReducer(aplicar(enviar()), { tipo: 'limpiar' })).toEqual(chatInicial());
  });
});
