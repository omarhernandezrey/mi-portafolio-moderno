/**
 * Costo de una llamada a Haiku 5.5. `usage.input_tokens` NO incluye los
 * tokens de caché: cada campo se cobra por separado.
 */
import {
  PERFILES,
  PERFIL_BOT,
  PRECIOS_USD_POR_MTOK,
  costoUsd,
  parametrosDePerfil,
  precioDe,
  sumarUso,
  USO_CERO,
} from '@/lib/bot/modelo';

const HAIKU = 'claude-haiku-5-5';
const USO_REF = { input_tokens: 1000, output_tokens: 500, cache_creation_input_tokens: 2000, cache_read_input_tokens: 10000 };

describe('costoUsd', () => {
  it('tabla literal de precios por millón de tokens', () => {
    expect(PRECIOS_USD_POR_MTOK).toEqual({
      'claude-haiku-5-5': { entrada: 0.1, salida: 0.5, escrituraCache: 0.125, lecturaCache: 0.01 },
      'claude-sonnet-5-5': { entrada: 2, salida: 10, escrituraCache: 2.5, lecturaCache: 0.1 },
      'claude-opus-5-5': { entrada: 4, salida: 20, escrituraCache: 5, lecturaCache: 0.2 },
    });
  });

  it('cada modelo se cobra con su tarifa (uso de referencia)', () => {
    expect(costoUsd(USO_REF, 'claude-haiku-5-5')).toBe(0.0007);
    expect(costoUsd(USO_REF, 'claude-sonnet-5-5')).toBe(0.013);
    expect(costoUsd(USO_REF, 'claude-opus-5-5')).toBe(0.026);
  });

  it('un id con fecha casa por prefijo', () => {
    expect(costoUsd(USO_REF, 'claude-sonnet-5-5-20261001')).toBe(0.013);
    expect(precioDe('claude-opus-5-5-20270101')).toEqual(PRECIOS_USD_POR_MTOK['claude-opus-5-5']);
  });

  it('un modelo desconocido se cobra a la tarifa más cara de la tabla', () => {
    expect(costoUsd(USO_REF, 'claude-modelo-que-no-existe')).toBe(0.026);
    expect(costoUsd(USO_REF, '')).toBe(0.026);
  });

  it('cobra por separado entrada, salida, escritura y lectura de caché', () => {
    const uso = {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
      cache_creation_input_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
    };
    expect(costoUsd(uso, HAIKU)).toBeCloseTo(0.1 + 0.5 + 0.125 + 0.01, 10);
  });

  it('una llamada típica con caché caliente cuesta una fracción de centavo', () => {
    const c = costoUsd({ input_tokens: 400, output_tokens: 120, cache_creation_input_tokens: 0, cache_read_input_tokens: 7000 }, HAIKU);
    expect(c).toBeCloseTo((400 * 0.1 + 120 * 0.5 + 7000 * 0.01) / 1e6, 10);
    expect(c).toBeLessThan(0.001);
  });

  it('los campos de caché pueden venir en null o ausentes', () => {
    expect(costoUsd({ input_tokens: 1000, output_tokens: 0, cache_creation_input_tokens: null, cache_read_input_tokens: null }, HAIKU)).toBeCloseTo(0.0001, 10);
    expect(costoUsd({ input_tokens: 0, output_tokens: 1000 }, HAIKU)).toBeCloseTo(0.0005, 10);
  });

  it('redondea a 6 decimales (así lo guarda la base)', () => {
    const c = costoUsd({ input_tokens: 3, output_tokens: 1 }, HAIKU);
    expect(c).toBe(Number(c.toFixed(6)));
  });
});

describe('sumarUso', () => {
  it('suma todos los campos, tratando null como cero', () => {
    const total = sumarUso(
      { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: null },
      { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: null, cache_read_input_tokens: 50 },
    );
    expect(total).toEqual({ input_tokens: 11, output_tokens: 7, cache_creation_input_tokens: 100, cache_read_input_tokens: 50 });
    expect(sumarUso(USO_CERO, USO_CERO)).toEqual(USO_CERO);
  });
});

describe('perfiles de modelo', () => {
  const adaptativo = { type: 'adaptive', display: 'omitted' } as const;

  it('exactamente los ocho perfiles', () => {
    expect(PERFILES).toEqual({
      haiku: { nombre: 'haiku', id: 'claude-haiku-5-5', thinking: { type: 'disabled' }, esfuerzo: null, maxTokens: 350 },
      'haiku-razona-low': { nombre: 'haiku-razona-low', id: 'claude-haiku-5-5', thinking: adaptativo, esfuerzo: 'low', maxTokens: 2048 },
      'haiku-razona-medium': { nombre: 'haiku-razona-medium', id: 'claude-haiku-5-5', thinking: adaptativo, esfuerzo: 'medium', maxTokens: 2048 },
      'haiku-razona-high': { nombre: 'haiku-razona-high', id: 'claude-haiku-5-5', thinking: adaptativo, esfuerzo: 'high', maxTokens: 2048 },
      'sonnet-razona-low': { nombre: 'sonnet-razona-low', id: 'claude-sonnet-5-5', thinking: adaptativo, esfuerzo: 'low', maxTokens: 2048 },
      'opus-razona-low': { nombre: 'opus-razona-low', id: 'claude-opus-5-5', thinking: adaptativo, esfuerzo: 'low', maxTokens: 2048 },
      'opus-razona-medium': { nombre: 'opus-razona-medium', id: 'claude-opus-5-5', thinking: adaptativo, esfuerzo: 'medium', maxTokens: 4096 },
      'opus-razona-high': { nombre: 'opus-razona-high', id: 'claude-opus-5-5', thinking: adaptativo, esfuerzo: 'high', maxTokens: 4096 },
    });
  });

  it('producción usa opus-razona-medium: con high la mediana de extremo a extremo en producción fue 6,0 s (31 dic 2026), sobre el tope de 6', () => {
    expect(PERFIL_BOT).toBe(PERFILES['opus-razona-medium']);
  });

  it('haiku: parámetros idénticos a los de hoy, sin output_config', () => {
    const p = parametrosDePerfil(PERFILES.haiku);
    expect(p).toEqual({ model: 'claude-haiku-5-5', max_tokens: 350, thinking: { type: 'disabled' } });
    expect(p).not.toHaveProperty('output_config');
  });

  it('opus-razona-low: thinking adaptativo omitido y esfuerzo low', () => {
    expect(parametrosDePerfil(PERFILES['opus-razona-low'])).toEqual({
      model: 'claude-opus-5-5',
      max_tokens: 2048,
      thinking: { type: 'adaptive', display: 'omitted' },
      output_config: { effort: 'low' },
    });
  });

  it.each(['medium', 'high'] as const)('opus-razona-%s: más margen de max_tokens y su esfuerzo', (esfuerzo) => {
    expect(parametrosDePerfil(PERFILES[`opus-razona-${esfuerzo}`])).toEqual({
      model: 'claude-opus-5-5',
      max_tokens: 4096,
      thinking: { type: 'adaptive', display: 'omitted' },
      output_config: { effort: esfuerzo },
    });
  });

  it('Sonnet y Opus rechazan thinking disabled: ningún perfil suyo lo usa', () => {
    for (const perfil of Object.values(PERFILES)) {
      if (perfil.id !== 'claude-haiku-5-5') expect(perfil.thinking.type).not.toBe('disabled');
    }
  });
});
