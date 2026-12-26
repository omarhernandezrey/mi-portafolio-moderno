/**
 * @jest-environment jsdom
 */
import type { Tarjeta } from '@/lib/bot/tarjetas';
import {
  CLAVE_STORAGE,
  CLAVE_STORAGE_V1,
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
    expect(CLAVE_STORAGE).toBe('robot-chat:v2');
    expect(CLAVE_STORAGE_V1).toBe('robot-chat:v1');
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

  describe('tarjetas y migración v1 → v2', () => {
    const PROYECTO: Tarjeta = { tipo: 'proyecto', id: 'p1', titulo: 'Tienda', descripcion: 'Una tienda', demo: 'https://demo.example/tienda' };
    const conTarjetas = (tarjetas: unknown) => ({ ...m(1), tarjetas });
    const guardado = (a: ReturnType<typeof almacenMemoria>) => JSON.parse(a.datos.get(CLAVE_STORAGE) ?? 'null');

    it('ida y vuelta con tarjetas', () => {
      const a = almacenMemoria();
      const con: MensajeChat = { ...m(1), tarjetas: [PROYECTO] };
      guardarHistorial([m(0), con], a);
      expect(cargarHistorial(a)).toEqual([m(0), con]);
    });

    it('sin tarjetas el campo no se guarda ni existe al leer', () => {
      const a = almacenMemoria();
      guardarHistorial([m(0), { ...m(1), tarjetas: [] }], a);
      expect(guardado(a)[1]).not.toHaveProperty('tarjetas');
      expect(cargarHistorial(a)[1]).not.toHaveProperty('tarjetas');
    });

    it('una tarjeta inválida se descarta sin perder el mensaje', () => {
      const a = almacenMemoria(JSON.stringify([m(0), conTarjetas([PROYECTO, { tipo: 'proyecto', id: 'x' }, 7])]));
      const r = cargarHistorial(a);
      expect(r).toHaveLength(2);
      expect(r[1]).toEqual({ ...m(1), tarjetas: [PROYECTO] });
    });

    it.each([['con todas inválidas', [{ tipo: 'raro' }]], ['que no es un array', 'hola']])(
      'tarjetas %s: el mensaje se conserva sin el campo',
      (_n, tarjetas) => {
        const a = almacenMemoria(JSON.stringify([conTarjetas(tarjetas)]));
        const r = cargarHistorial(a);
        expect(r).toEqual([m(1)]);
        expect(r[0]).not.toHaveProperty('tarjetas');
      },
    );

    it('migra un v1 válido: carga sus mensajes, escribe v2 y borra v1', () => {
      const a = almacenMemoria();
      a.datos.set(CLAVE_STORAGE_V1, JSON.stringify([m(0), m(1)]));
      expect(cargarHistorial(a)).toEqual([m(0), m(1)]);
      expect(guardado(a)).toEqual([m(0), m(1)]);
      expect(a.datos.has(CLAVE_STORAGE_V1)).toBe(false);
    });

    it('un v1 inválido se borra y no deja v2', () => {
      const a = almacenMemoria();
      a.datos.set(CLAVE_STORAGE_V1, '{roto');
      expect(cargarHistorial(a)).toEqual([]);
      expect(a.datos.has(CLAVE_STORAGE_V1)).toBe(false);
      expect(a.datos.has(CLAVE_STORAGE)).toBe(false);
    });

    it('con v2 presente no se toca v1', () => {
      const a = almacenMemoria(JSON.stringify([m(5)]));
      a.datos.set(CLAVE_STORAGE_V1, JSON.stringify([m(0)]));
      expect(cargarHistorial(a)).toEqual([m(5)]);
    });

    it('borrarHistorial borra ambas claves', () => {
      const a = almacenMemoria(JSON.stringify([m(0)]));
      a.datos.set(CLAVE_STORAGE_V1, JSON.stringify([m(0)]));
      borrarHistorial(a);
      expect(a.datos.size).toBe(0);
    });
  });
});
