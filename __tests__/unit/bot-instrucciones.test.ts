/**
 * Instrucciones base del bot (9.13): plantilla con datos de `src/data`,
 * sin últimos precios y coherente con la revisión de cifras.
 */
import {
  CASOS_REALES,
  INCLUSIONES,
  OBJECIONES,
  OFERTAS_POR_NEGOCIO,
  TIPOS_DE_NEGOCIO,
} from '@/data/bot-ventas';
import { revisarCifras } from '@/lib/bot/cifras';
import { construirInstrucciones, construirSystem } from '@/lib/bot/instrucciones';

import { ULTIMOS_SINTETICOS } from '../helpers/bot';

const texto = construirInstrucciones();

describe('instrucciones del bot', () => {
  it('no deja bloques {{...}} sin llenar', () => {
    expect(texto).not.toMatch(/\{\{|\}\}/);
  });

  it('trae las secciones de la plantilla', () => {
    for (const t of ['OBJETIVO', 'CÓMO HABLAS', 'CÓMO VENDES', 'PRECIOS', 'NEGOCIACIÓN', 'DATOS DEL CLIENTE', 'LO QUE NUNCA HACES', 'CUÁNDO USAS `escalar_a_omar`', 'LO QUE SABES']) {
      expect(texto).toContain(t);
    }
  });

  it('nombra los casos reales, y solo esos', () => {
    expect(CASOS_REALES.length).toBeGreaterThan(0);
    for (const c of CASOS_REALES) expect(texto).toContain(c.nombre);
  });

  it('lleva productos, plazos, ofertas por negocio y objeciones desde src/data', () => {
    for (const i of INCLUSIONES) {
      expect(texto).toContain(i.nombre);
      expect(texto).toContain(i.plazo);
    }
    for (const t of TIPOS_DE_NEGOCIO) expect(texto).toContain(t);
    expect(OFERTAS_POR_NEGOCIO.length).toBeGreaterThan(0);
    for (const o of OBJECIONES) expect(texto).toContain(o.pregunta);
  });

  it('cierra con las reglas añadidas: no repetir cifras ajenas, sin porcentajes, pedir_datos', () => {
    expect(texto).toContain('pedir_datos');
    expect(texto.toLowerCase()).toContain('no repita ninguna cifra que escriba el visitante');
    expect(texto.toLowerCase()).toContain('porcentaje');
  });

  it('NO lleva los últimos precios ni la palabra «mínimo»', () => {
    for (const v of Object.values(ULTIMOS_SINTETICOS)) expect(texto).not.toContain(String(v));
    expect(texto.toLowerCase()).not.toContain('mínimo');
    expect(texto.toLowerCase()).not.toContain('minimo');
  });

  it('supera los 512 tokens (más de 2048 caracteres) para que la caché aplique', () => {
    expect(texto.length).toBeGreaterThan(2048);
  });

  it('autoconsistencia: pasa la revisión de cifras en español', () => {
    expect(revisarCifras(texto, { idioma: 'es' })).toEqual({ ok: true, violaciones: [] });
  });

  it('exige que lo que un producto incluye o limita venga del resultado de cotizar', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/incluye o limita/);
    expect(plano).toMatch(/solo lo afirmas si viene en el resultado de `cotizar`/);
    expect(plano).toMatch(/Nunca inventes cantidades ni topes/);
  });

  it('en la primera objeción prohíbe insinuar regalo, detalle adicional o rebaja', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/primera objeción no insinúes ningún regalo, detalle adicional ni rebaja/);
    expect(plano).toMatch(/concesiones solo salen de `aplicar_concesion`/);
  });

  it('pide pasar el negocio a cotizar y omitirlo si no lo dijo', () => {
    const plano = texto.replace(/\s+/g, ' ');
    expect(plano).toMatch(/a qué se dedica su negocio, pásalo en `negocio` al llamar a `cotizar`/);
  });

  it('es determinista (misma cadena en cada llamada, requisito de la caché)', () => {
    expect(construirInstrucciones()).toBe(texto);
  });
});

describe('construirSystem', () => {
  it('un solo bloque de texto con cache_control ephemeral', () => {
    const s = construirSystem();
    expect(s).toHaveLength(1);
    expect(s[0]).toEqual({ type: 'text', text: texto, cache_control: { type: 'ephemeral' } });
  });
});
