/**
 * Costo de una llamada a Haiku 5.5. `usage.input_tokens` NO incluye los
 * tokens de caché: cada campo se cobra por separado.
 */
import { MODELO_BOT, PRECIO_USD_POR_MTOK, costoUsd, sumarUso, USO_CERO } from '@/lib/bot/modelo';

describe('costoUsd', () => {
  it('usa el modelo y los precios por millón de tokens de Haiku 5.5', () => {
    expect(MODELO_BOT).toBe('claude-haiku-5-5');
    expect(PRECIO_USD_POR_MTOK).toEqual({ entrada: 0.1, salida: 0.5, escrituraCache: 0.125, lecturaCache: 0.01 });
  });

  it('cobra por separado entrada, salida, escritura y lectura de caché', () => {
    const uso = {
      input_tokens: 1_000_000,
      output_tokens: 1_000_000,
      cache_creation_input_tokens: 1_000_000,
      cache_read_input_tokens: 1_000_000,
    };
    expect(costoUsd(uso)).toBeCloseTo(0.1 + 0.5 + 0.125 + 0.01, 10);
  });

  it('una llamada típica con caché caliente cuesta una fracción de centavo', () => {
    const c = costoUsd({ input_tokens: 400, output_tokens: 120, cache_creation_input_tokens: 0, cache_read_input_tokens: 7000 });
    expect(c).toBeCloseTo((400 * 0.1 + 120 * 0.5 + 7000 * 0.01) / 1e6, 10);
    expect(c).toBeLessThan(0.001);
  });

  it('los campos de caché pueden venir en null o ausentes', () => {
    expect(costoUsd({ input_tokens: 1000, output_tokens: 0, cache_creation_input_tokens: null, cache_read_input_tokens: null })).toBeCloseTo(0.0001, 10);
    expect(costoUsd({ input_tokens: 0, output_tokens: 1000 })).toBeCloseTo(0.0005, 10);
  });

  it('redondea a 6 decimales (así lo guarda la base)', () => {
    const c = costoUsd({ input_tokens: 3, output_tokens: 1 });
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
