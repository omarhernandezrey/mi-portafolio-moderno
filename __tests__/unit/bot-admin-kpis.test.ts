/** Indicadores del mes: `calcularKpis` es pura; `cargarKpis` consulta mes actual y anterior en hora de Bogotá. */
import { calcularKpis, cargarKpis, type ConteosMes } from '@/lib/bot/admin';
import { TOPE_MENSUAL_USD } from '@/lib/bot/limites';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { crearDbAdminFalsa, type Tablas } from '../helpers/dbBotAdmin';

const CERO: ConteosMes = { conversaciones: 0, conDatos: 0, cotizaciones: 0 };
const mes = (p: Partial<ConteosMes> = {}): ConteosMes => ({ ...CERO, ...p });
const VACIO = { actual: CERO, anterior: CERO, gastoMesUsd: 0 };

describe('calcularKpis', () => {
  it('sin conversaciones: ceros y razones nulas (nunca NaN)', () => {
    const k = calcularKpis(VACIO);
    expect(k.conversaciones).toEqual({ valor: 0, anterior: 0 });
    expect(k.conDatos).toEqual({ valor: 0, anterior: 0 });
    expect(k.cotizaciones).toEqual({ valor: 0, anterior: 0 });
    expect(k.tasaCaptura).toBeNull();
    expect(k.costoPorLead).toBeNull();
    expect(k.gasto).toEqual({ usd: 0, topeUsd: TOPE_MENSUAL_USD, fraccion: 0 });
  });

  it('tasa de captura = con datos ÷ conversaciones', () => {
    expect(calcularKpis({ ...VACIO, actual: mes({ conversaciones: 4, conDatos: 1 }) }).tasaCaptura).toBeCloseTo(0.25, 10);
  });

  it('tasa de captura de 100 %', () => {
    expect(calcularKpis({ ...VACIO, actual: mes({ conversaciones: 1, conDatos: 1 }) }).tasaCaptura).toBe(1);
  });

  it('el mes anterior se informa aparte y no se mezcla con el actual', () => {
    const k = calcularKpis({
      actual: mes({ conversaciones: 1, conDatos: 1, cotizaciones: 1 }),
      anterior: mes({ conversaciones: 3, conDatos: 2, cotizaciones: 1 }),
      gastoMesUsd: 0,
    });
    expect(k.conversaciones).toEqual({ valor: 1, anterior: 3 });
    expect(k.conDatos).toEqual({ valor: 1, anterior: 2 });
    expect(k.cotizaciones).toEqual({ valor: 1, anterior: 1 });
  });

  it('gasto: fracción del tope de 90 USD', () => {
    const k = calcularKpis({ ...VACIO, gastoMesUsd: 45 });
    expect(k.gasto).toEqual({ usd: 45, topeUsd: 90, fraccion: 0.5 });
  });

  it('gasto por encima del tope: la fracción supera 1 (la interfaz la recorta)', () => {
    expect(calcularKpis({ ...VACIO, gastoMesUsd: 99 }).gasto.fraccion).toBeCloseTo(1.1, 10);
  });

  it('gasto no finito (suma que no pudo completarse): fracción 1, sin NaN', () => {
    const k = calcularKpis({ ...VACIO, gastoMesUsd: Number.POSITIVE_INFINITY });
    expect(k.gasto.fraccion).toBe(1);
  });

  it('costo por lead = gasto ÷ con datos; nulo si nadie dejó datos', () => {
    expect(calcularKpis({ ...VACIO, actual: mes({ conversaciones: 3, conDatos: 2 }), gastoMesUsd: 3 }).costoPorLead).toBe(1.5);
    expect(calcularKpis({ ...VACIO, actual: mes({ conversaciones: 2 }), gastoMesUsd: 3 }).costoPorLead).toBeNull();
  });

  it('con gasto 0 y datos, el costo por lead es 0 (no "sin datos")', () => {
    expect(calcularKpis({ ...VACIO, actual: mes({ conversaciones: 1, conDatos: 1 }) }).costoPorLead).toBe(0);
  });
});

describe('cargarKpis', () => {
  // 15 de marzo de 2026 a las 10:00 en Bogotá (UTC-5) = 15:00 UTC.
  const AHORA = new Date('2026-03-15T15:00:00.000Z');
  // Inicio de mes en Bogotá = 05:00 UTC del día 1.
  const MARZO = '2026-03-01T05:00:00.000Z';
  const FEBRERO = '2026-02-01T05:00:00.000Z';

  const conv = (id: string, creada: string, extra: Record<string, unknown> = {}) => ({
    id,
    variant: VARIANTE_BOT,
    bot_status: 'open',
    visitor_phone: null,
    visitor_email: null,
    quoted_service: null,
    created_at: creada,
    ...extra,
  });

  it('separa mes actual y anterior por el límite de Bogotá, no por el de UTC', async () => {
    const tablas: Tablas = {
      conversations: [
        conv('a', '2026-03-01T04:59:59.000Z', { bot_status: 'with_contact' }), // aún febrero en Bogotá
        conv('b', MARZO, { quoted_service: 'landing' }), // primer instante de marzo
        conv('c', '2026-03-10T12:00:00.000Z', { visitor_email: 'a@b.c' }),
        conv('d', FEBRERO), // primer instante de febrero
        conv('e', '2026-01-31T23:00:00.000Z'), // enero: fuera
        conv('f', '2026-03-12T12:00:00.000Z', { variant: 'A' }), // chat viejo: fuera
      ],
      messages: [
        { role: 'assistant', cost_usd: 1.5, created_at: '2026-03-02T10:00:00.000Z' },
        { role: 'assistant', cost_usd: 2, created_at: '2026-03-05T10:00:00.000Z' },
        { role: 'assistant', cost_usd: 9, created_at: '2026-02-20T10:00:00.000Z' }, // mes pasado: no suma
        { role: 'user', cost_usd: null, created_at: '2026-03-03T10:00:00.000Z' },
      ],
    };
    const k = await cargarKpis(crearDbAdminFalsa(tablas), AHORA);
    expect(k.conversaciones).toEqual({ valor: 2, anterior: 2 });
    expect(k.conDatos).toEqual({ valor: 1, anterior: 1 });
    expect(k.cotizaciones).toEqual({ valor: 1, anterior: 0 });
    expect(k.gasto.usd).toBe(3.5);
    expect(k.costoPorLead).toBe(3.5);
  });

  it('en enero el mes anterior es diciembre del año previo', async () => {
    const tablas: Tablas = {
      conversations: [
        conv('a', '2025-12-01T05:00:00.000Z'),
        conv('b', '2025-12-31T20:00:00.000Z'),
        conv('c', '2025-11-30T20:00:00.000Z'),
        conv('d', '2026-01-02T12:00:00.000Z'),
      ],
    };
    const k = await cargarKpis(crearDbAdminFalsa(tablas), new Date('2026-01-10T15:00:00.000Z'));
    expect(k.conversaciones).toEqual({ valor: 1, anterior: 2 });
  });

  it('en marzo el mes anterior es febrero aunque tenga 28 días', async () => {
    const tablas: Tablas = {
      conversations: [conv('a', '2026-02-28T23:00:00.000Z'), conv('b', '2026-01-31T23:00:00.000Z')],
    };
    const k = await cargarKpis(crearDbAdminFalsa(tablas), AHORA);
    expect(k.conversaciones.anterior).toBe(1);
  });

  it('"con datos" = with_contact, o celular, o correo no vacíos; cada conversación cuenta una vez', async () => {
    const tablas: Tablas = {
      conversations: [
        conv('a', '2026-03-02T12:00:00.000Z', { bot_status: 'with_contact', visitor_phone: '1', visitor_email: 'a@b.c' }),
        conv('b', '2026-03-02T12:00:00.000Z', { visitor_phone: '3001112233' }),
        conv('c', '2026-03-02T12:00:00.000Z', { visitor_email: 'a@example.com' }),
        conv('d', '2026-03-02T12:00:00.000Z', { visitor_phone: '', visitor_email: '   ' }),
        conv('e', '2026-03-02T12:00:00.000Z', { bot_status: 'escalated', quoted_service: ' ' }),
      ],
    };
    const k = await cargarKpis(crearDbAdminFalsa(tablas), AHORA);
    expect(k.conversaciones.valor).toBe(5);
    expect(k.conDatos.valor).toBe(3);
    expect(k.cotizaciones.valor).toBe(0);
  });

  it('cuenta en la base: dos RPC (mes actual y anterior), sin descargar filas de conversaciones', async () => {
    const consultas: { tabla: string; modo: string }[] = [];
    await cargarKpis(crearDbAdminFalsa({ conversations: [conv('a', MARZO)] }, { consultas }), AHORA);
    expect(consultas.filter((c) => c.tabla === 'rpc:bot_conteos_mes')).toHaveLength(2);
    expect(consultas.filter((c) => c.tabla === 'conversations')).toHaveLength(0);
  });

  it('sin datos: indicadores en cero y razones nulas', async () => {
    const k = await cargarKpis(crearDbAdminFalsa({}), AHORA);
    expect(k.conversaciones.valor).toBe(0);
    expect(k.tasaCaptura).toBeNull();
    expect(k.costoPorLead).toBeNull();
  });

  it('si la base falla, lanza un error sin detalle', async () => {
    await expect(cargarKpis(crearDbAdminFalsa({}, { fallar: ['rpc:bot_conteos_mes'] }), AHORA)).rejects.toThrow(/^bot-db cargarKpis: XX000$/);
  });
});
