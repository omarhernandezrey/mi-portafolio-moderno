/**
 * Las inclusiones de `cotizar` llegan redactadas para ir dentro de una frase (sin mayúsculas a media frase,
 * con los nombres propios intactos), en español y en inglés, y el inglés nunca nombra Wompi.
 */
import { INCLUSIONES, NOMBRE_SERVICIO, NOMBRE_SERVICIO_EN } from '@/data/bot-ventas';
import { aFrase, fraseDeInclusiones, unirEnFrase } from '@/lib/bot/fraseInclusiones';

describe('aFrase', () => {
  it.each([
    ['Botón de WhatsApp', 'botón de WhatsApp'],
    ['Se ve bien en el celular', 'se ve bien en el celular'],
    ['SEO básico', 'SEO básico'],
    ['Pagos con Wompi', 'pagos con Wompi'],
    ['WhatsApp y Google', 'WhatsApp y Google'],
    ['2 rondas de ajustes', '2 rondas de ajustes'],
    ['Up to 5 pages', 'up to 5 pages'],
  ])('%s -> %s', (entrada, esperado) => {
    expect(aFrase(entrada)).toBe(esperado);
  });
});

describe('unirEnFrase', () => {
  it('español: comas y «y» antes del último', () => {
    expect(unirEnFrase(['a', 'b', 'c'], 'es')).toBe('a, b y c');
    expect(unirEnFrase(['a', 'b'], 'es')).toBe('a y b');
    expect(unirEnFrase(['a'], 'es')).toBe('a');
    expect(unirEnFrase([], 'es')).toBe('');
  });
  it('español: «e» ante una palabra que empieza por «i»', () => {
    expect(unirEnFrase(['a', 'incluso b'], 'es')).toBe('a e incluso b');
  });
  it('español, negación: «ni» antes del último', () => {
    expect(unirEnFrase(['dominio', 'logo'], 'es', 'ni')).toBe('dominio ni logo');
  });
  it('inglés: «and» con coma antes del último y «or» en la negación', () => {
    expect(unirEnFrase(['a', 'b', 'c'], 'en')).toBe('a, b, and c');
    expect(unirEnFrase(['a', 'b'], 'en')).toBe('a and b');
    expect(unirEnFrase(['a', 'b', 'c'], 'en', 'ni')).toBe('a, b, or c');
  });
});

describe('fraseDeInclusiones', () => {
  it('la página de una vista, como la pidió Omar', () => {
    expect(fraseDeInclusiones('landing', 'es')?.incluye).toBe(
      'una vista con hasta 5 secciones, botón de WhatsApp y certificado de seguridad',
    );
  });
  it('en inglés, la misma frase traducida', () => {
    expect(fraseDeInclusiones('landing', 'en')?.incluye).toBe(
      'one page with up to 5 sections, WhatsApp button, and security certificate',
    );
  });
  it('lo que no incluye, con «ni» en español', () => {
    expect(fraseDeInclusiones('landing', 'es')?.noIncluye).toBe('dominio, fotos profesionales, logo ni redacción larga');
  });
  it('un servicio sin inclusiones definidas devuelve null', () => {
    expect(fraseDeInclusiones('retainer', 'es')).toBeNull();
    expect(fraseDeInclusiones('retainer', 'en')).toBeNull();
  });
  it.each(INCLUSIONES.map((i) => [i.producto] as const))('%s: ninguna frase tiene mayúscula inicial ni viñetas', (p) => {
    for (const idioma of ['es', 'en'] as const) {
      const f = fraseDeInclusiones(p, idioma)!;
      for (const txt of [f.incluye, f.noIncluye]) {
        expect(txt).not.toMatch(/^[A-ZÁÉÍÓÚÑ][a-záéíóúñ]/);
        expect(txt).not.toMatch(/;|•|\n/);
        expect(txt.length).toBeGreaterThan(0);
      }
    }
  });
});

describe('datos de inclusiones en inglés', () => {
  it.each(INCLUSIONES.map((i) => [i.producto, i] as const))('%s: el inglés tiene la misma forma que el español', (_p, i) => {
    expect(i.en.incluye).toHaveLength(i.incluye.length);
    expect(i.en.noIncluye).toHaveLength(i.noIncluye.length);
    expect(i.en.plazo.length).toBeGreaterThan(0);
    expect(i.destacadas.length).toBeGreaterThan(0);
    for (const n of i.destacadas) {
      expect(Number.isInteger(n) && n >= 0 && n < i.incluye.length).toBe(true);
    }
  });

  it('el inglés no nombra Wompi: es la pasarela de Colombia y solo aplica al cobrar en pesos', () => {
    const textoEn = JSON.stringify([INCLUSIONES.map((i) => i.en), Object.values(NOMBRE_SERVICIO_EN)]);
    expect(textoEn).not.toMatch(/wompi/i);
  });

  it('hay nombre en inglés para cada servicio', () => {
    expect(Object.keys(NOMBRE_SERVICIO_EN).sort()).toEqual(Object.keys(NOMBRE_SERVICIO).sort());
  });
});
