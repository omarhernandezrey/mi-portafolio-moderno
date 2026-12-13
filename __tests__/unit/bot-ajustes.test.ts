/** Interruptor del bot en `bot_settings`: falla seguro (apagado) y guarda con el actor. */
import { conCacheCorta, guardarInterruptor, leerInterruptor } from '@/lib/bot/ajustes';
import { crearDbAdminFalsa, type Tablas } from '../helpers/dbBotAdmin';

const USUARIO = '5b0f7c6e-1d0a-4a43-9a64-0a1f1f6a2b11';

describe('leerInterruptor', () => {
  let error: jest.SpyInstance;
  beforeEach(() => {
    error = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => error.mockRestore());

  it('devuelve true solo si la fila está encendida', async () => {
    expect(await leerInterruptor(crearDbAdminFalsa({ bot_settings: [{ id: true, enabled: true }] }))).toBe(true);
    expect(await leerInterruptor(crearDbAdminFalsa({ bot_settings: [{ id: true, enabled: false }] }))).toBe(false);
  });

  it('sin fila: apagado', async () => {
    expect(await leerInterruptor(crearDbAdminFalsa({}))).toBe(false);
  });

  it('un valor que no es booleano true cuenta como apagado', async () => {
    expect(await leerInterruptor(crearDbAdminFalsa({ bot_settings: [{ id: true, enabled: 'true' }] }))).toBe(false);
  });

  it('error de la base: apagado y el log no lleva datos', async () => {
    const db = crearDbAdminFalsa({ bot_settings: [{ id: true, enabled: true }] }, { fallar: ['bot_settings'] });
    expect(await leerInterruptor(db)).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(error.mock.calls)).not.toContain(USUARIO);
  });

  it('si el cliente lanza: apagado', async () => {
    const db = {
      from: () => {
        throw new Error('red caída');
      },
    } as never;
    expect(await leerInterruptor(db)).toBe(false);
  });
});

describe('guardarInterruptor', () => {
  it('crea la fila id=true cuando no existe', async () => {
    const tablas: Tablas = {};
    await guardarInterruptor(crearDbAdminFalsa(tablas), true, USUARIO);
    expect(tablas.bot_settings).toHaveLength(1);
    expect(tablas.bot_settings[0]).toMatchObject({ id: true, enabled: true, updated_by: USUARIO });
    expect(typeof tablas.bot_settings[0].updated_at).toBe('string');
  });

  it('actualiza la fila única y no crea otra', async () => {
    const tablas: Tablas = { bot_settings: [{ id: true, enabled: true, updated_by: null }] };
    await guardarInterruptor(crearDbAdminFalsa(tablas), false, USUARIO);
    expect(tablas.bot_settings).toHaveLength(1);
    expect(tablas.bot_settings[0]).toMatchObject({ enabled: false, updated_by: USUARIO });
  });

  it('lanza un error sin el detalle de la base si falla', async () => {
    const db = crearDbAdminFalsa({}, { fallar: ['bot_settings'] });
    await expect(guardarInterruptor(db, true, USUARIO)).rejects.toThrow('bot-db guardarInterruptor: XX000');
  });
});

describe('conCacheCorta', () => {
  const reloj = () => {
    let t = 1_000;
    return { ahora: () => t, avanzar: (ms: number) => (t += ms) };
  };

  it('dentro del TTL no vuelve a leer la base', async () => {
    const r = reloj();
    const leer = jest.fn().mockResolvedValue(true);
    const c = conCacheCorta(leer, 5_000, r.ahora);
    expect(await c.leer()).toBe(true);
    r.avanzar(4_999);
    expect(await c.leer()).toBe(true);
    expect(leer).toHaveBeenCalledTimes(1);
  });

  it('vencido el TTL, lee otra vez y ve el cambio', async () => {
    const r = reloj();
    const leer = jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const c = conCacheCorta(leer, 5_000, r.ahora);
    expect(await c.leer()).toBe(true);
    r.avanzar(5_000);
    expect(await c.leer()).toBe(false);
    expect(leer).toHaveBeenCalledTimes(2);
  });

  it('invalidar obliga a leer en la siguiente llamada', async () => {
    const r = reloj();
    const leer = jest.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    const c = conCacheCorta(leer, 5_000, r.ahora);
    await c.leer();
    c.invalidar();
    expect(await c.leer()).toBe(false);
  });

  it('dos lecturas simultáneas comparten una sola consulta', async () => {
    let soltar: (v: boolean) => void = () => {};
    const leer = jest.fn(() => new Promise<boolean>((res) => (soltar = res)));
    const c = conCacheCorta(leer, 5_000, reloj().ahora);
    const a = c.leer();
    const b = c.leer();
    soltar(true);
    expect(await Promise.all([a, b])).toEqual([true, true]);
    expect(leer).toHaveBeenCalledTimes(1);
  });

  it('si la lectura lanza, no se queda colgada: la siguiente vuelve a intentar', async () => {
    const leer = jest.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValueOnce(true);
    const c = conCacheCorta(leer, 5_000, reloj().ahora);
    await expect(c.leer()).rejects.toThrow('x');
    expect(await c.leer()).toBe(true);
  });
});
