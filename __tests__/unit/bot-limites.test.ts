/**
 * Límites del bot: ritmo, tamaño de conversación, conversaciones por IP,
 * tope de gasto y HMAC de la IP. Todo en memoria.
 */
import {
  MAX_CONVERSACIONES_POR_IP,
  MAX_MENSAJES_POR_CONVERSACION,
  MIN_MS_ENTRE_MENSAJES,
  TOPE_DIARIO_USD,
  TOPE_MENSUAL_USD,
  extraerIp,
  hashIp,
  inicioDiaBogota,
  inicioMesBogota,
  revisarLimiteIp,
  revisarLimitesConversacion,
  topeDeGastoAlcanzado,
} from '@/lib/bot/limites';
import { crearRepositorioMemoria } from '@/lib/bot/repositorioMemoria';

import { nuevaConversacion } from '../helpers/bot';

const T0 = Date.parse('2026-12-13T15:00:00.000Z'); // 10:00 en Bogotá

beforeEach(() => {
  jest.useFakeTimers();
  jest.setSystemTime(T0);
});
afterEach(() => jest.useRealTimers());

describe('hashIp', () => {
  it('es HMAC-SHA256 en hex, estable y distinto por secreto', () => {
    const a = hashIp('203.0.113.7', 'secreto-uno');
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(hashIp('203.0.113.7', 'secreto-uno')).toBe(a);
    expect(hashIp('203.0.113.7', 'secreto-dos')).not.toBe(a);
    expect(hashIp('203.0.113.8', 'secreto-uno')).not.toBe(a);
    expect(a).not.toContain('203');
  });
});

describe('extraerIp', () => {
  it('prefiere x-real-ip; si no, el ÚLTIMO de x-forwarded-for (el primero lo controla el cliente); si no, null', () => {
    expect(extraerIp(new Headers({ 'x-forwarded-for': '1.1.1.1, 203.0.113.7' }))).toBe('203.0.113.7');
    expect(extraerIp(new Headers({ 'x-real-ip': '198.51.100.2', 'x-forwarded-for': '1.1.1.1' }))).toBe('198.51.100.2');
    expect(extraerIp(new Headers())).toBeNull();
  });
});

describe('revisarLimitesConversacion', () => {
  it('conversación sin mensajes: pasa', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    expect(await revisarLimitesConversacion(repo, conv.id, new Date(T0))).toEqual({ ok: true });
  });

  it('un mensaje antes de 3 s: ritmo; pasados 3 s: pasa', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: 'hola' });
    const pronto = await revisarLimitesConversacion(repo, conv.id, new Date(T0 + MIN_MS_ENTRE_MENSAJES - 1));
    expect(pronto).toMatchObject({ ok: false, motivo: 'ritmo' });
    const luego = await revisarLimitesConversacion(repo, conv.id, new Date(T0 + MIN_MS_ENTRE_MENSAJES));
    expect(luego).toEqual({ ok: true });
  });

  it('30 mensajes del usuario: el siguiente se rechaza', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    for (let i = 0; i < MAX_MENSAJES_POR_CONVERSACION; i++) {
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: `m${i}` });
    }
    const r = await revisarLimitesConversacion(repo, conv.id, new Date(T0 + 60_000));
    expect(r).toMatchObject({ ok: false, motivo: 'conversacion' });
  });

  it('con 29 mensajes todavía pasa', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    for (let i = 0; i < MAX_MENSAJES_POR_CONVERSACION - 1; i++) {
      await repo.guardarMensaje({ conversacionId: conv.id, role: 'user', content: `m${i}` });
    }
    expect(await revisarLimitesConversacion(repo, conv.id, new Date(T0 + 60_000))).toEqual({ ok: true });
  });
});

describe('revisarLimiteIp', () => {
  async function conversacionesDeIp(repo: ReturnType<typeof crearRepositorioMemoria>, n: number, ipHash: string) {
    for (let i = 0; i < n; i++) {
      await repo.crear({
        sessionId: `00000000-0000-4000-8000-00000000000${i}`,
        idioma: 'es',
        startPage: '/',
        referrer: null,
        device: 'desktop',
        ipHash,
      });
    }
  }

  it('hasta 2 conversaciones en 24 h deja crear la tercera', async () => {
    const repo = crearRepositorioMemoria();
    await conversacionesDeIp(repo, MAX_CONVERSACIONES_POR_IP - 1, 'h1');
    expect(await revisarLimiteIp(repo, 'h1', new Date(T0))).toEqual({ ok: true });
  });

  it('con 3 conversaciones en 24 h rechaza la siguiente', async () => {
    const repo = crearRepositorioMemoria();
    await conversacionesDeIp(repo, MAX_CONVERSACIONES_POR_IP, 'h1');
    expect(await revisarLimiteIp(repo, 'h1', new Date(T0))).toMatchObject({ ok: false, motivo: 'ip' });
    expect(await revisarLimiteIp(repo, 'otra', new Date(T0))).toEqual({ ok: true });
  });

  it('pasadas 24 h ya no cuentan', async () => {
    const repo = crearRepositorioMemoria();
    await conversacionesDeIp(repo, MAX_CONVERSACIONES_POR_IP, 'h1');
    expect(await revisarLimiteIp(repo, 'h1', new Date(T0 + 24 * 3600_000 + 1000))).toEqual({ ok: true });
  });
});

describe('tope de gasto', () => {
  it('Bogotá: el día y el mes empiezan a las 05:00 UTC', () => {
    expect(inicioDiaBogota(new Date(T0))).toBe('2026-12-13T05:00:00.000Z');
    expect(inicioMesBogota(new Date(T0))).toBe('2026-12-01T05:00:00.000Z');
    // 02:00 UTC del 13 sigue siendo el 12 en Bogotá
    expect(inicioDiaBogota(new Date('2026-12-13T02:00:00.000Z'))).toBe('2026-12-12T05:00:00.000Z');
    // 02:00 UTC del 1 de enero sigue siendo diciembre en Bogotá
    expect(inicioMesBogota(new Date('2027-01-01T02:00:00.000Z'))).toBe('2026-12-01T05:00:00.000Z');
  });

  it('por debajo de los topes: no se alcanza', async () => {
    const repo = crearRepositorioMemoria();
    repo.gastoExtraUsd = TOPE_DIARIO_USD - 0.01;
    expect(await topeDeGastoAlcanzado(repo, new Date(T0))).toBe(false);
  });

  it('5 USD en el día: se alcanza', async () => {
    const repo = crearRepositorioMemoria();
    repo.gastoExtraUsd = TOPE_DIARIO_USD;
    expect(await topeDeGastoAlcanzado(repo, new Date(T0))).toBe(true);
  });

  it('90 USD en el mes: se alcanza aunque el día vaya bien', async () => {
    const repo = crearRepositorioMemoria();
    const conv = await nuevaConversacion(repo);
    // gasto de un día anterior del mismo mes
    jest.setSystemTime(T0 - 3 * 24 * 3600_000);
    await repo.guardarMensaje({ conversacionId: conv.id, role: 'assistant', content: 'x', costUsd: TOPE_MENSUAL_USD });
    jest.setSystemTime(T0);
    expect(await topeDeGastoAlcanzado(repo, new Date(T0))).toBe(true);
  });
});
