/**
 * @jest-environment jsdom
 */
import {
  CLAVE_STORAGE,
  MAX_MENSAJES_GUARDADOS,
  almacenSesion,
  borrarHistorial,
  cargarHistorial,
  guardarHistorial,
  type AlmacenChat,
} from '@/lib/robot/chat/persistencia';
import type { MensajeChat } from '@/lib/robot/chat/types';

const m = (i: number, estado: MensajeChat['estado'] = 'ok'): MensajeChat => ({ id: `m${i}`, rol: i % 2 ? 'asistente' : 'usuario', texto: `t${i}`, estado });

function almacenMemoria(inicial?: string): AlmacenChat & { datos: Map<string, string> } {
  const datos = new Map<string, string>(inicial === undefined ? [] : [[CLAVE_STORAGE, inicial]]);
  return {
    datos,
    getItem: (k) => datos.get(k) ?? null,
    setItem: (k, v) => void datos.set(k, v),
    removeItem: (k) => void datos.delete(k),
  };
}

const quePeta = (): AlmacenChat => {
  const err = () => {
    throw new Error('SecurityError');
  };
  return { getItem: err, setItem: err, removeItem: err };
};

describe('persistencia del chat', () => {
  it('la clave está versionada', () => {
    expect(CLAVE_STORAGE).toBe('robot-chat:v1');
  });

  it('guarda y recupera el historial', () => {
    const a = almacenMemoria();
    guardarHistorial([m(0), m(1)], a);
    expect(cargarHistorial(a)).toEqual([m(0), m(1)]);
  });

  it('guarda como máximo 50 mensajes (los últimos) y solo los completos', () => {
    const a = almacenMemoria();
    guardarHistorial([...Array.from({ length: 60 }, (_, i) => m(i)), m(99, 'error'), m(100, 'cancelado')], a);
    const r = cargarHistorial(a);
    expect(r).toHaveLength(MAX_MENSAJES_GUARDADOS);
    expect(r[0]!.id).toBe('m10');
    expect(r[r.length - 1]!.id).toBe('m59');
  });

  it('un historial vacío elimina la clave', () => {
    const a = almacenMemoria('[]');
    guardarHistorial([], a);
    expect(a.datos.has(CLAVE_STORAGE)).toBe(false);
  });

  it.each([
    ['JSON roto', '{no es json'],
    ['no es un array', '{"a":1}'],
    ['mensaje con rol inválido', JSON.stringify([{ id: '1', rol: 'root', texto: 'x', estado: 'ok' }])],
    ['mensaje sin texto', JSON.stringify([{ id: '1', rol: 'usuario', estado: 'ok' }])],
    ['más de 50 mensajes', JSON.stringify(Array.from({ length: 51 }, (_, i) => m(i)))],
    ['texto gigante', JSON.stringify([{ id: '1', rol: 'usuario', texto: 'x'.repeat(30_000), estado: 'ok' }])],
  ])('datos corruptos (%s): se descartan sin lanzar', (_n, crudo) => {
    const a = almacenMemoria(crudo);
    expect(cargarHistorial(a)).toEqual([]);
    expect(a.datos.has(CLAVE_STORAGE)).toBe(false);
  });

  it('sin almacén o con almacén que lanza, nada se rompe', () => {
    expect(cargarHistorial(null)).toEqual([]);
    expect(() => guardarHistorial([m(0)], null)).not.toThrow();
    expect(() => borrarHistorial(null)).not.toThrow();
    const p = quePeta();
    expect(cargarHistorial(p)).toEqual([]);
    expect(() => guardarHistorial([m(0)], p)).not.toThrow();
    expect(() => borrarHistorial(p)).not.toThrow();
  });

  it('almacenSesion devuelve null si acceder a sessionStorage lanza', () => {
    const espia = jest.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('bloqueado');
    });
    expect(almacenSesion()).toBeNull();
    expect(cargarHistorial()).toEqual([]);
    espia.mockRestore();
  });

  it('usa sessionStorage real por defecto', () => {
    window.sessionStorage.clear();
    guardarHistorial([m(0)]);
    expect(window.sessionStorage.getItem(CLAVE_STORAGE)).not.toBeNull();
    expect(cargarHistorial()).toEqual([m(0)]);
    borrarHistorial();
    expect(cargarHistorial()).toEqual([]);
  });
});
