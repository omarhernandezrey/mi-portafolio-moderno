/**
 * Contrato de las tarjetas y del flujo NDJSON (`src/lib/bot/tarjetas.ts`): lectura tolerante,
 * `esUrlHttps` y la ida y vuelta de las líneas del flujo.
 */
import {
  MAX_TARJETAS_POR_MENSAJE,
  claveDeTarjeta,
  esUrlHttps,
  leerLineaNdjson,
  leerTarjetas,
  lineaNdjson,
  tarjetaSchema,
  type EventoBot,
  type Tarjeta,
  type TarjetaCotizacion,
  type TarjetaProyecto,
} from '@/lib/bot/tarjetas';

const proyecto = (id = 'tienda-lizz'): TarjetaProyecto => ({
  tipo: 'proyecto',
  id,
  titulo: 'Tienda Lizz',
  descripcion: 'Tienda en línea con carrito, pagos y contacto.',
  demo: 'https://ejemplo.vercel.app/',
});

const cotizacion = (servicio = 'landing'): TarjetaCotizacion => ({
  tipo: 'cotizacion',
  servicio,
  nombre: 'Página de una sola sección',
  precio: '$ 1.000.000',
  pago: 'único',
  hasta: null,
  plazo: '5 días',
  incluye: ['Diseño adaptable'],
  noIncluye: ['Dominio'],
  dominio: 'Va aparte.',
  muestra: null,
});

describe('esUrlHttps', () => {
  it('solo acepta https', () => {
    expect(esUrlHttps('https://omarhernandezrey.com/')).toBe(true);
    expect(esUrlHttps('http://omarhernandezrey.com/')).toBe(false);
    expect(esUrlHttps('javascript:alert(1)')).toBe(false);
    expect(esUrlHttps('')).toBe(false);
    expect(esUrlHttps('no es una url')).toBe(false);
  });
});

describe('leerTarjetas', () => {
  it('lo que no es un arreglo da []', () => {
    for (const v of [undefined, null, 'x', 3, {}, { tipo: 'proyecto' }]) expect(leerTarjetas(v)).toEqual([]);
  });

  it('descarta el campo desconocido sin perder la tarjeta', () => {
    const r = leerTarjetas([{ ...proyecto(), extra: 'ruido' }]);
    expect(r).toEqual([proyecto()]);
    expect('extra' in r[0]).toBe(false);
  });

  it('omite el elemento inválido y conserva los demás', () => {
    const r = leerTarjetas([proyecto('a'), { tipo: 'proyecto', id: 'b' }, 'basura', null, cotizacion(), { ...proyecto('c'), demo: 'http://x.com' }]);
    expect(r.map(claveDeTarjeta)).toEqual(['proyecto:a', 'cotizacion:landing']);
  });

  it('quita los repetidos', () => {
    expect(leerTarjetas([proyecto('a'), proyecto('a'), cotizacion(), cotizacion()]).map(claveDeTarjeta)).toEqual([
      'proyecto:a',
      'cotizacion:landing',
    ]);
  });

  it(`corta en ${MAX_TARJETAS_POR_MENSAJE}`, () => {
    const r = leerTarjetas(['a', 'b', 'c', 'd', 'e'].map((i) => proyecto(i)));
    expect(r).toHaveLength(MAX_TARJETAS_POR_MENSAJE);
    expect(r.map(claveDeTarjeta)).toEqual(['proyecto:a', 'proyecto:b', 'proyecto:c']);
  });

  it('el esquema acepta ambas formas', () => {
    expect(tarjetaSchema.safeParse(proyecto()).success).toBe(true);
    expect(tarjetaSchema.safeParse(cotizacion()).success).toBe(true);
  });
});

describe('NDJSON', () => {
  const eventos: EventoBot[] = [
    { t: 'estado', clave: 'cotizando' },
    { t: 'texto', v: 'Hola' },
    { t: 'tarjetas', v: [proyecto(), cotizacion()] as Tarjeta[] },
    { t: 'fin', estado: 'ok' },
  ];

  it.each(eventos)('ida y vuelta de %j', (evento) => {
    const linea = lineaNdjson(evento);
    expect(linea.endsWith('\n')).toBe(true);
    expect(linea.slice(0, -1)).not.toContain('\n');
    expect(leerLineaNdjson(linea)).toEqual(evento);
  });

  it('línea vacía, no JSON o evento desconocido dan null', () => {
    expect(leerLineaNdjson('')).toBeNull();
    expect(leerLineaNdjson('   \n')).toBeNull();
    expect(leerLineaNdjson('{no es json')).toBeNull();
    expect(leerLineaNdjson(JSON.stringify({ t: 'otro', v: 1 }))).toBeNull();
    expect(leerLineaNdjson(JSON.stringify({ t: 'estado', clave: 'inventada' }))).toBeNull();
  });

  it('tarjetas sin ninguna válida da null; con alguna válida conserva solo esa', () => {
    expect(leerLineaNdjson(JSON.stringify({ t: 'tarjetas', v: [{ tipo: 'proyecto' }, 3] }))).toBeNull();
    expect(leerLineaNdjson(JSON.stringify({ t: 'tarjetas', v: [] }))).toBeNull();
    expect(leerLineaNdjson(JSON.stringify({ t: 'tarjetas', v: [{ tipo: 'x' }, proyecto()] }))).toEqual({
      t: 'tarjetas',
      v: [proyecto()],
    });
  });
});

describe('marco de la demo (falla 1, segunda ronda)', () => {
  it('se conserva cuando llega y su ausencia se lee como «sin visor» (undefined)', () => {
    expect(leerTarjetas([{ ...proyecto('a'), marco: true }])).toEqual([{ ...proyecto('a'), marco: true }]);
    expect(leerTarjetas([{ ...proyecto('b'), marco: false }])).toEqual([{ ...proyecto('b'), marco: false }]);
    const [vieja] = leerTarjetas([proyecto('c')]);
    expect(vieja).toEqual(proyecto('c'));
    expect((vieja as TarjetaProyecto).marco).toBeUndefined();
  });

  it('un valor que no es booleano invalida la tarjeta', () => {
    expect(leerTarjetas([{ ...proyecto('a'), marco: 'sí' }])).toEqual([]);
  });
});
