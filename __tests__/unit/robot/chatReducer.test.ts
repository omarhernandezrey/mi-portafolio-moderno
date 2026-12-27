import type { Tarjeta } from '@/lib/bot/tarjetas';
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

  describe('actividad y tarjetas', () => {
    const PROYECTO: Tarjeta = { tipo: 'proyecto', id: 'p1', titulo: 'Tienda', descripcion: 'Una tienda', demo: 'https://demo.example/tienda' };
    const act = (clave: 'cotizando' | 'proyectos'): ChatAction => ({ tipo: 'actividad', clave });

    it('la actividad solo se registra con el chat ocupado', () => {
      expect(chatInicial().actividad).toBeNull();
      const s = chatInicial();
      expect(chatReducer(s, act('cotizando'))).toBe(s);
      expect(aplicar(enviar(), act('cotizando')).actividad).toBe('cotizando');
      expect(aplicar(enviar(), act('cotizando'), act('proyectos')).actividad).toBe('proyectos');
    });

    it.each([
      ['terminado', [{ tipo: 'token', texto: 'x' }, { tipo: 'terminado' }]],
      ['error', [{ tipo: 'error', codigo: 'red' }]],
      ['cancelar', [{ tipo: 'cancelar' }]],
      ['limpiar', [{ tipo: 'limpiar' }]],
    ] as Array<[string, ChatAction[]]>)('la actividad vuelve a null con %s', (_nombre, acciones) => {
      const base = aplicar(enviar(), act('cotizando'));
      expect(acciones.reduce(chatReducer, base).actividad).toBeNull();
    });

    it('la actividad vuelve a null al enviar de nuevo tras un error', () => {
      const e = aplicar(enviar(), act('cotizando'), { tipo: 'error', codigo: 'red' });
      expect(e.actividad).toBeNull();
      expect(chatReducer(e, enviar('otro', 2)).actividad).toBeNull();
    });

    it('reintentar limpia la actividad', () => {
      const e = aplicar(enviar(), act('cotizando'), { tipo: 'error', codigo: 'red' });
      expect(chatReducer(e, { tipo: 'reintentar', idAsistente: 'a2' }).actividad).toBeNull();
    });

    it('las tarjetas se adjuntan al mensaje del asistente en curso', () => {
      const s = aplicar(enviar(), { tipo: 'token', texto: 'Mira' }, { tipo: 'tarjetas', tarjetas: [PROYECTO] });
      expect(s.mensajes[1]!.tarjetas).toEqual([PROYECTO]);
      const fin = chatReducer(s, { tipo: 'terminado' });
      expect(fin.mensajes[1]).toMatchObject({ estado: 'ok', tarjetas: [PROYECTO] });
    });

    it('sin mensaje del asistente aún, o con lista vacía, se ignoran', () => {
      const pensando = aplicar(enviar());
      expect(chatReducer(pensando, { tipo: 'tarjetas', tarjetas: [PROYECTO] })).toBe(pensando);
      const hablando = aplicar(enviar(), { tipo: 'token', texto: 'x' });
      expect(chatReducer(hablando, { tipo: 'tarjetas', tarjetas: [] })).toBe(hablando);
      const reposo = chatInicial();
      expect(chatReducer(reposo, { tipo: 'tarjetas', tarjetas: [PROYECTO] })).toBe(reposo);
    });

    it('un mensaje con error o cancelado conserva sus tarjetas; reintentar las descarta', () => {
      const base = [enviar(), { tipo: 'token', texto: 'x' }, { tipo: 'tarjetas', tarjetas: [PROYECTO] }] as ChatAction[];
      const conError = aplicar(...base, { tipo: 'error', codigo: 'red' });
      expect(conError.mensajes[1]).toMatchObject({ estado: 'error', tarjetas: [PROYECTO] });
      expect(aplicar(...base, { tipo: 'cancelar' }).mensajes[1]).toMatchObject({ estado: 'cancelado', tarjetas: [PROYECTO] });
      const r = chatReducer(conError, { tipo: 'reintentar', idAsistente: 'a2' });
      expect(r.mensajes.map((m) => m.id)).toEqual(['u1']);
    });
  });
});
