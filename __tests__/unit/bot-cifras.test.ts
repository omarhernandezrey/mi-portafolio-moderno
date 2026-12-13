import { CONDICIONES } from '@/data/bot-ventas';
import { COSTO_DOMINIO_ANUAL_COP, EXTRAS_COP, PRECIOS_COP, PRECIOS_USD, formatoCop, formatoUsd } from '@/data/precios';
import { cifrasPermitidas, revisarCifras } from '@/lib/bot/cifras';

const es = (texto: string, extras: number[] = []) => revisarCifras(texto, { idioma: 'es', extras });
const en = (texto: string, extras: number[] = []) => revisarCifras(texto, { idioma: 'en', extras });

describe('revisarCifras: lo que SÍ pasa', () => {
  it.each([
    ['precio de lista', `La página queda en ${formatoCop(PRECIOS_COP.landing.min)}, pago único.`],
    ['rango «desde»', `El SEO va desde ${formatoCop(PRECIOS_COP.seoTecnico.min)} hasta ${formatoCop(PRECIOS_COP.seoTecnico.max)}.`],
    ['COP con sufijo', `Vale ${formatoCop(PRECIOS_COP.ecommerce.min)} COP.`],
    ['extra', `Una sección adicional cuesta ${formatoCop(EXTRAS_COP.seccionAdicional)}.`],
    ['dominio', `El dominio vale entre ${formatoCop(COSTO_DOMINIO_ANUAL_COP.min)} y ${formatoCop(COSTO_DOMINIO_ANUAL_COP.max)} al año.`],
    ['mantenimiento', `El mantenimiento es ${formatoCop(PRECIOS_COP.mantenimiento.min)} al mes.`],
    ['anticipo del sitio', `Se paga el ${CONDICIONES.pago.anticipoPorcentaje} % al aprobar la muestra y el resto al entregar.`],
    ['anticipo pegado', `El anticipo es del ${CONDICIONES.pago.anticipoPorcentaje}% al aprobar.`],
    ['celular sin formato', 'Escríbale al 3001234567 cuando quiera.'],
    ['celular con +57 y espacios', 'Le escribimos al +57 300 123 4567 mañana.'],
    ['celular con puntos', 'Anotado el 300.123.4567.'],
    ['año', 'Desde 2026 trabajamos así.'],
    ['ley', 'Se rige por la Ley 1581 de 2012.'],
    ['plazos y conteos', 'Son 5 días hábiles, 2 rondas de ajustes y hasta 20 productos; vale 15 días la cotización.'],
    ['número menor de 1000 sin marca', 'Tiene 3 sedes y 150 clientes al mes.'],
  ])('%s', (_n, texto) => {
    expect(es(texto)).toEqual({ ok: true, violaciones: [] });
  });

  it('acepta en inglés los precios en dólares de PRECIOS_USD', () => {
    expect(en(`An online store starts at ${formatoUsd(PRECIOS_USD.ecommerce.min)} USD.`).ok).toBe(true);
    expect(en(`It goes up to US${formatoUsd(PRECIOS_USD.ecommerce.max)}.`).ok).toBe(true);
  });

  it('acepta las cifras extra de este turno (resultado de una herramienta)', () => {
    expect(es('Última oferta: $211.000.', [211_000]).ok).toBe(true);
  });
});

describe('revisarCifras: lo que NO pasa', () => {
  it.each([
    ['$ con separador', 'Se la dejo en $175.000.'],
    ['$ sin separador', 'Se la dejo en $175000.'],
    ['sin $, con separador de miles', 'Quedaría en 175.000 y listo.'],
    ['coma de miles', 'Quedaría en 175.000 y listo.'],
    ['COP', 'Son 175000 COP.'],
    ['pesos', 'Son 175 mil pesos.'],
    ['150 mil', 'Se la dejo en 175 mil.'],
    ['199k', 'Se la dejo en 199k.'],
    ['2,7 millones', 'Cuesta 2,7 millones.'],
    ['un millón', 'Cuesta un millón.'],
    ['medio millón', 'Cuesta medio millón.'],
    ['USD', 'Cuesta 300 USD.'],
    ['US$ menor de 1000', 'Cuesta US$300.'],
    ['$ menor de 1000', 'Cuesta $300.'],
    ['dólares', 'Cuesta 300 dólares.'],
    ['porcentaje', 'Le hago un 20 % de descuento.'],
    ['porcentaje pegado', 'Le hago 15% menos.'],
    ['precio de lista inventado', 'La página queda en $251.000.'],
    ['cifra que repite el visitante', 'Usted dice $175.000, entiendo.'],
  ])('%s', (_n, texto) => {
    const r = es(texto);
    expect(r.ok).toBe(false);
    expect(r.violaciones.length).toBeGreaterThan(0);
  });

  it('el 50 % que el sitio permite para el anticipo NO vale como descuento', () => {
    expect(es('Le aplico 50 % de descuento.').ok).toBe(false);
    expect(es('Autorizado el descuento del 50 %.').ok).toBe(false);
    expect(es('Con una rebaja de 50% queda.').ok).toBe(false);
  });

  it('un último precio que no se ha concedido no pasa', () => {
    // 211000 sintético: sin concesión no está en las cifras permitidas.
    expect(es('Se la dejo en $211.000.').ok).toBe(false);
  });

  it('en inglés no se aceptan pesos', () => {
    expect(en(`It costs ${formatoCop(PRECIOS_COP.ecommerce.min)}.`).ok).toBe(false);
  });

  it('no deja pasar los números en letras con mil o millones', () => {
    expect(es('Quedaría en doscientos mil.').ok).toBe(false);
    expect(es('Son dos millones.').ok).toBe(false);
  });
});

describe('cifrasPermitidas', () => {
  it('sale de los datos: min y max de las dos escalas, extras, dominio y regalos', () => {
    const c = cifrasPermitidas('es');
    expect(c.has(PRECIOS_COP.landing.min)).toBe(true);
    expect(c.has(PRECIOS_COP.ecommerceMedida.max)).toBe(true);
    expect(c.has(EXTRAS_COP.productosAdicionales10)).toBe(true);
    expect(c.has(COSTO_DOMINIO_ANUAL_COP.max)).toBe(true);
    expect(c.has(PRECIOS_USD.landing.min)).toBe(false); // en español no se habla en dólares
    expect(cifrasPermitidas('en').has(PRECIOS_USD.landing.min)).toBe(true);
    expect(cifrasPermitidas('en').has(PRECIOS_COP.landing.min)).toBe(false);
  });
});

describe('revisarCifras: falsos negativos de la revisión (todo número ≥1000 es candidato)', () => {
  it.each([
    ['número ≥1000 sin marca', 'Eso cuesta 137000 en total.'],
    ['miles con espacio', 'Queda en 137 000 al mes.'],
    ['millones con espacios', 'El proyecto vale 4 000 000 completo.'],
    ['miles con espacio duro', 'Queda en 137\u00a0000 al mes.'],
    ['millones con espacio duro estrecho', 'El proyecto vale 4\u202f000\u202f000 completo.'],
    ['lucas', 'Se lo dejo en 137 lucas.'],
    ['porcentaje en letras', 'Le doy treinta por ciento menos.'],
    ['porcentaje en letras sin descuento', 'Es un veinte por ciento más barato.'],
    ['mitad de precio', 'Se lo dejo a mitad de precio.'],
    ['a mitad', 'Queda a mitad.'],
    ['mitad del precio', 'Le cobro la mitad del precio.'],
    ['inglés: one hundred dollars', 'It is one hundred dollars.'],
    ['inglés: two thousand', 'It costs two thousand.'],
    ['inglés: 199 thousand', 'It costs 199 thousand.'],
    ['inglés: 1.5M', 'The project is 1.5M.'],
    ['inglés: thirty percent', 'You get thirty percent off.'],
    ['inglés: half price', 'I can do half price.'],
    ['mil pesos', 'Cuesta mil pesos.'],
    ['un año suelto no cubre un valor cercano', 'Cuesta 2100 pesos.'],
  ])('%s', (_n, texto) => {
    const r = revisarCifras(texto, { idioma: /^(It|The|You|I )/.test(texto) ? 'en' : 'es' });
    expect(r.ok).toBe(false);
    expect(r.violaciones.length).toBeGreaterThan(0);
  });

  it.each([
    ['año 19xx', 'Fundada en 1998 y activa desde 2024.'],
    ['ley', 'Ley 1581 de 2012 y el decreto de 2013.'],
    ['plazo en días', 'Son 1500 días de garantía no; son 15 días hábiles.'],
    ['«mil gracias» no es cifra', 'Mil gracias por escribir.'],
    ['la mitad sin contexto de precio', 'Revisamos la mitad de los textos hoy.'],
    ['una cifra permitida sin formato', `Vale ${PRECIOS_COP.landing.min}.`],
    ['una cifra permitida con espacio', `Vale ${formatoCop(PRECIOS_COP.landing.min).replace('$', '').replace(/\./g, ' ')}.`],
  ])('sigue pasando: %s', (_n, texto) => {
    const r = es(texto);
    // «1500 días»: es un plazo, no una cifra monetaria
    expect(r).toEqual({ ok: true, violaciones: [] });
  });
});
