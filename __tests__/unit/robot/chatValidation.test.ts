import type { MensajeChat } from '@/lib/robot/chat/types';
import {
  MAX_CARACTERES_MENSAJE,
  MAX_MENSAJES_TRANSPORTE,
  historialParaTransporte,
  sanitizarTexto,
  validarTextoUsuario,
} from '@/lib/robot/chat/validation';

describe('validarTextoUsuario', () => {
  it('recorta espacios y acepta texto normal', () => {
    expect(validarTextoUsuario('  hola  ')).toEqual({ ok: true, texto: 'hola' });
  });

  it('rechaza vacío, solo espacios y solo caracteres de control', () => {
    for (const v of ['', '   ', '\n\t ', '\u0000\u0007\u001b']) expect(validarTextoUsuario(v)).toEqual({ ok: false, motivo: 'vacio' });
  });

  it('rechaza lo que no es string', () => {
    for (const v of [null, undefined, 42, {}]) expect(validarTextoUsuario(v)).toEqual({ ok: false, motivo: 'invalido' });
  });

  it('acepta exactamente 1000 caracteres y rechaza 1001', () => {
    expect(validarTextoUsuario('a'.repeat(MAX_CARACTERES_MENSAJE)).ok).toBe(true);
    expect(validarTextoUsuario('a'.repeat(MAX_CARACTERES_MENSAJE + 1))).toEqual({ ok: false, motivo: 'largo' });
  });

  it('sanitiza caracteres de control y bidireccionales, conserva saltos de línea', () => {
    expect(sanitizarTexto('a\u0000b\u0007c‮d')).toBe('abcd');
    expect(sanitizarTexto('uno\r\ndos\rtres\tcuatro')).toBe('uno\ndos\ntres\tcuatro');
  });

  it('quita los de ancho cero pero conserva el ZWJ de los emojis compuestos', () => {
    expect(sanitizarTexto('a​b‌c‎d⁦e')).toBe('abcde');
    const familia = '\u{1F468}‍\u{1F469}‍\u{1F467}';
    expect(sanitizarTexto(`hola ${familia}`)).toBe(`hola ${familia}`);
  });

  it('el HTML se deja como texto (no se interpreta ni se elimina)', () => {
    expect(validarTextoUsuario('<img src=x onerror=alert(1)>')).toEqual({ ok: true, texto: '<img src=x onerror=alert(1)>' });
  });
});

describe('historialParaTransporte', () => {
  const msg = (i: number, estado: MensajeChat['estado'] = 'ok'): MensajeChat => ({
    id: `m${i}`,
    rol: i % 2 === 0 ? 'usuario' : 'asistente',
    texto: `t${i}`,
    estado,
  });

  it('envía como máximo los últimos 20 mensajes, en orden y solo rol+texto', () => {
    const h = historialParaTransporte(Array.from({ length: 35 }, (_, i) => msg(i)));
    expect(h).toHaveLength(MAX_MENSAJES_TRANSPORTE);
    expect(h[0]!.texto).toBe('t15');
    expect(h[19]!.texto).toBe('t34');
    expect(Object.keys(h[0]!).sort()).toEqual(['rol', 'texto']);
  });

  it('omite respuestas canceladas o con error', () => {
    const h = historialParaTransporte([msg(0), msg(1, 'error'), msg(2), msg(3, 'cancelado')]);
    expect(h.map((m) => m.texto)).toEqual(['t0', 't2']);
  });
});
