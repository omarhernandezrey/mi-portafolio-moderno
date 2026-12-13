/**
 * Revisión de cifras (9.8, fila 1). Antes de emitir una respuesta, el
 * servidor busca toda cifra monetaria o porcentaje y comprueba que esté entre
 * las permitidas. Una cifra que no lo está —inventada por el modelo, o
 * repetida de lo que escribió el visitante— bloquea la respuesta.
 *
 * Cuenta como cifra monetaria:
 *   - la que lleva `$`, `US$`, `USD`, `COP` o «pesos»/«dólares»;
 *   - la que tiene separador de miles (249.000 o 249,000);
 *   - «150 mil», «199k», «1,5 millones», «un millón», «medio millón» y los
 *     números en letras seguidos de «mil» o «millones»;
 *   - TODO número de 1000 o más, tenga o no marca: «137000», «137 000»,
 *     «4 000 000» (espacio o espacio duro), «137 lucas», «199 thousand», «1.5M»,
 *     «one hundred dollars», «mil pesos»;
 *   - todo porcentaje, también en letras («treinta por ciento», «thirty
 *     percent»), salvo los que dice el sitio (el 50 % del anticipo) y nunca
 *     junto a «descuento» o «rebaja»;
 *   - «mitad» y «half» junto a precio, costo o descuento, y «a mitad».
 * No cuenta (excepciones): celulares, años 19xx y 20xx, «Ley 1581 de 2012»,
 * plazos («15 días», «2 rondas») y cualquier número suelto menor de 1000 sin
 * marca monetaria. Un falso positivo conservador es aceptable; un falso
 * negativo no.
 */
import { CONDICIONES, REGALOS } from '@/data/bot-ventas';
import { COSTO_DOMINIO_ANUAL_COP, EXTRAS_COP, PRECIOS_COP, PRECIOS_USD } from '@/data/precios';

export type IdiomaBot = 'es' | 'en';

export interface OpcionesCifras {
  idioma: IdiomaBot;
  /** Cifras permitidas solo para este turno: lo que devolvieron las herramientas y el último precio ya concedido. */
  extras?: Iterable<number>;
}

export interface ResultadoCifras {
  ok: boolean;
  violaciones: string[];
}

/** Porcentajes que el sitio publica: el anticipo y el saldo. */
const PORCENTAJES_PERMITIDOS: ReadonlySet<number> = new Set([
  CONDICIONES.pago.anticipoPorcentaje,
  CONDICIONES.pago.saldoPorcentaje,
]);

/** Si un porcentaje aparece cerca de estas palabras, es un descuento: nunca se permite. */
const CONTEXTO_DESCUENTO = /descuent|rebaj|dto\b|promoci|oferta|menos|off\b|discount/iu;
const VENTANA_CONTEXTO = 30;

/** Cifras que el bot puede decir sin consultar una herramienta, a partir de los datos del sitio. */
export function cifrasPermitidas(idioma: IdiomaBot): Set<number> {
  const permitidas = new Set<number>();
  if (idioma === 'en') {
    for (const banda of Object.values(PRECIOS_USD)) {
      permitidas.add(banda.min);
      permitidas.add(banda.max);
    }
    return permitidas;
  }
  for (const banda of Object.values(PRECIOS_COP)) {
    permitidas.add(banda.min);
    permitidas.add(banda.max);
  }
  for (const valor of Object.values(EXTRAS_COP)) permitidas.add(valor);
  permitidas.add(COSTO_DOMINIO_ANUAL_COP.min);
  permitidas.add(COSTO_DOMINIO_ANUAL_COP.max);
  for (const regalos of Object.values(REGALOS)) for (const r of regalos) permitidas.add(r.valor);
  return permitidas;
}

const NO_LETRA = String.raw`(?<![\p{L}\d])`;
const FIN_PALABRA = String.raw`(?![\p{L}\d])`;
const NUM = String.raw`\d{1,3}(?: \d{3})+(?![\d])|\d+(?:[.,]\d+)*`;

const NUMERAL =
  'un|una|medio|media|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|once|doce|quince|veinte|treinta|cuarenta|' +
  'cincuenta|sesenta|setenta|ochenta|noventa|cien|ciento|doscientos|trescientos|cuatrocientos|quinientos|' +
  'seiscientos|setecientos|ochocientos|novecientos';

const TELEFONO = /(?<![\d$])(?:\+?57[\s-]?)?3\d{2}[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/gu;
const NUMERO_MIL_MILLONES = new RegExp(
  `${NO_LETRA}(\\d+(?:[.,]\\d+)?)\\s*(millones|millón|millon|mil)${FIN_PALABRA}`,
  'giu',
);
const PALABRA_MILLON = new RegExp(`${NO_LETRA}(${NUMERAL})\\s+(millones|millón|millon)${FIN_PALABRA}`, 'giu');
const PALABRA_MIL = new RegExp(`${NO_LETRA}(${NUMERAL})\\s+mil${FIN_PALABRA}`, 'giu');
const NUMERO_K = new RegExp(`${NO_LETRA}(\\d+(?:[.,]\\d+)?)\\s?k${FIN_PALABRA}`, 'giu');
const MARCA_ANTES = new RegExp(`(?:USD|COP|US\\$|\\$)\\s*(${NUM})`, 'giu');
const MARCA_DESPUES = new RegExp(
  `${NO_LETRA}(${NUM})\\s*(?:USD|COP|pesos|dólares|dolares|dólar|dolar|US\\$|\\$)(?![\\p{L}])`,
  'giu',
);
const MILES = /(?<![\d.,])\d{1,3}(?:[.,]\d{3})+(?!\d)/gu;
const PORCENTAJE = /(\d+(?:[.,]\d+)?)\s*(?:%|por\s?ciento|per\s?cent|percent)/giu;
/** «treinta por ciento», «thirty percent»: la palabra antes de «por ciento». */
const PORCENTAJE_LETRAS = /(?<![\p{L}\d])([\p{L}]+)\s+(?:por\s?ciento|per\s?cent|percent)(?![\p{L}])/giu;

const PORCENTAJE_PALABRA: Record<string, number> = {
  cincuenta: 50, fifty: 50,
};

/* Excepciones al «todo número ≥1000». */
const LEY = /(?<![\p{L}\d])(?:ley|decreto|resoluci[óo]n|law|act)\s+(?:n[°ºo.]*\s*)?\d+(?:\s+(?:de|of)\s+\d{4})?/giu;
const ANIO = /(?<![\d.,])(?:19|20)\d{2}(?![\d]|[.,]\d)/gu;
const PLAZO = /(?<![\d.,])\d+\s*(?:d[ií]as?|semanas?|rondas?|meses|horas?|days?|weeks?|rounds?|months?|hours?)(?![\p{L}\d])/giu;

/* Números ≥1000 sin marca monetaria. */
const MILES_ESPACIO = /(?<![\d.,])\d{1,3}(?:[ ]\d{3})+(?![\d]|[.,]\d)/gu;
const NUMERO_LUCAS = new RegExp(
  `${NO_LETRA}(\\d+(?:[.,]\\d+)?|${NUMERAL})\\s*(lucas?|lukas?|palos?|barras?)${FIN_PALABRA}`,
  'giu',
);
const NUMERO_MAGNITUD_EN = new RegExp(
  `${NO_LETRA}(\\d+(?:[.,]\\d+)?)\\s*(thousand|million|billion|grand|bn|m)${FIN_PALABRA}`,
  'giu',
);
const NUM_EN =
  'a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty|fifty|sixty|' +
  'seventy|eighty|ninety|hundred';
const PALABRA_MAGNITUD_EN = new RegExp(
  `${NO_LETRA}(?:(?:${NUM_EN})[\\s-]+)*(?:hundred|thousand|million|billion)${FIN_PALABRA}`,
  'giu',
);
const MIL_SUELTO = new RegExp(`${NO_LETRA}mil(?=\\s+(?:pesos|d[óo]lares|dolares|cop|usd|\\d|(?:${NUMERAL})${FIN_PALABRA}))`, 'giu');
const NUMERO_SUELTO = /(?<![\p{L}\d.,])\d{4,}(?![\d])/gu;

/** «mitad» (y «half») junto a precio, costo o descuento, y «a mitad» a secas. */
const MITAD = /(?<![\p{L}\d])(?:mitad|half)(?![\p{L}\d])/giu;
const A_MITAD = /(?<![\p{L}\d])a\s+(?:la\s+)?mitad(?![\p{L}\d])/giu;
const CONTEXTO_PRECIO = /precio|costo|cuesta|valor|cobr|descuent|rebaj|tarifa|price|cost|off|rate|charge/iu;

/** Valor numérico de «249.000», «249,000», «1,5», «300» o «149,50». NaN si no se entiende. */
function parsear(crudo: string): number {
  const texto = crudo.replace(/[\s\u00a0\u202f]/g, '');
  if (/^\d{1,3}(?:[.,]\d{3})+$/.test(texto)) return Number(texto.replace(/[.,]/g, ''));
  if (/^\d+[.,]\d{1,2}$/.test(texto)) return Number(texto.replace(',', '.'));
  if (/^\d+$/.test(texto)) return Number(texto);
  return Number.NaN;
}

function valorPalabra(palabra: string): number {
  const p = palabra.toLowerCase();
  if (p === 'un' || p === 'una') return 1;
  if (p === 'medio' || p === 'media') return 0.5;
  return Number.NaN;
}

/** Revisa `texto` y devuelve las cifras que no están permitidas. */
export function revisarCifras(texto: string, { idioma, extras = [] }: OpcionesCifras): ResultadoCifras {
  const permitidas = cifrasPermitidas(idioma);
  for (const e of extras) permitidas.add(e);

  const violaciones: string[] = [];
  const original = texto.replace(/[\u00a0\u202f]/g, ' ');
  let trabajo = original;

  // Cada pasada reemplaza lo encontrado por espacios del mismo largo, para no contarlo dos veces.
  const buscar = (re: RegExp, valor: (m: RegExpExecArray) => number | null): void => {
    trabajo = trabajo.replace(re, (...args) => {
      const m = args.slice(0, -2) as unknown as RegExpExecArray;
      const v = valor(m);
      if (v !== null && !(Number.isFinite(v) && permitidas.has(v))) violaciones.push(String(m[0]).trim());
      return ' '.repeat(String(m[0]).length);
    });
  };

  buscar(TELEFONO, () => null);
  buscar(NUMERO_MIL_MILLONES, (m) => {
    const base = parsear(m[1]);
    return base * (/^mil$/i.test(m[2]) ? 1_000 : 1_000_000);
  });
  buscar(PALABRA_MILLON, (m) => valorPalabra(m[1]) * 1_000_000);
  buscar(PALABRA_MIL, () => Number.NaN);
  buscar(NUMERO_K, (m) => parsear(m[1]) * 1_000);
  buscar(MARCA_ANTES, (m) => parsear(m[1]));
  buscar(MARCA_DESPUES, (m) => parsear(m[1]));
  buscar(MILES, (m) => parsear(m[0]));

  // Excepciones: lo que NO es una cifra aunque tenga 4 dígitos.
  buscar(LEY, () => null);
  buscar(PLAZO, () => null);
  buscar(ANIO, () => null);

  // Número ≥1000 con otra marca o sin ninguna.
  buscar(MILES_ESPACIO, (m) => parsear(m[0]));
  buscar(NUMERO_LUCAS, (m) => {
    const base = /^\d/.test(m[1]) ? parsear(m[1]) : Number.NaN;
    return /^pal|^barr/i.test(m[2]) ? base * 1_000_000 : base * 1_000;
  });
  buscar(NUMERO_MAGNITUD_EN, (m) => {
    const factor = /^(?:thousand|grand)$/i.test(m[2]) ? 1_000 : /^(?:million|m)$/i.test(m[2]) ? 1_000_000 : 1_000_000_000;
    return parsear(m[1]) * factor;
  });
  buscar(PALABRA_MAGNITUD_EN, () => Number.NaN);
  buscar(MIL_SUELTO, () => Number.NaN);
  buscar(NUMERO_SUELTO, (m) => parsear(m[0]));

  // «mitad»: solo cuenta junto a precio, costo o descuento (la mitad de los textos no es una cifra).
  buscar(A_MITAD, () => Number.NaN);
  for (const m of trabajo.matchAll(MITAD)) {
    const inicio = m.index ?? 0;
    const ventana = original.slice(Math.max(0, inicio - VENTANA_CONTEXTO), inicio + m[0].length + VENTANA_CONTEXTO);
    if (CONTEXTO_PRECIO.test(ventana)) violaciones.push(m[0].trim());
  }

  // Porcentajes: se mira el contexto en el texto original (mismo largo que `trabajo`).
  for (const m of trabajo.matchAll(PORCENTAJE)) {
    const inicio = m.index ?? 0;
    const ventana = original.slice(Math.max(0, inicio - VENTANA_CONTEXTO), inicio + m[0].length + VENTANA_CONTEXTO);
    const valor = parsear(m[1]);
    const permitido = Number.isFinite(valor) && PORCENTAJES_PERMITIDOS.has(valor) && !CONTEXTO_DESCUENTO.test(ventana);
    if (!permitido) violaciones.push(m[0].trim());
  }

  // Porcentajes en letras: solo el 50 del sitio (y nunca como descuento).
  for (const m of trabajo.matchAll(PORCENTAJE_LETRAS)) {
    const inicio = m.index ?? 0;
    const ventana = original.slice(Math.max(0, inicio - VENTANA_CONTEXTO), inicio + m[0].length + VENTANA_CONTEXTO);
    const valor = PORCENTAJE_PALABRA[m[1].toLowerCase()];
    const permitido = valor !== undefined && PORCENTAJES_PERMITIDOS.has(valor) && !CONTEXTO_DESCUENTO.test(ventana);
    if (!permitido) violaciones.push(m[0].trim());
  }

  return { ok: violaciones.length === 0, violaciones };
}
