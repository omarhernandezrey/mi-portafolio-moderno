/**
 * Lo que incluye y lo que no incluye un producto, redactado para ir DENTRO de una frase del bot.
 *
 * Los datos de `src/data/bot-ventas.ts` están escritos como viñetas («Botón de WhatsApp»). Si el modelo las copia
 * tal cual deja mayúsculas a media frase. Aquí se pasan a minúscula inicial (conservando siglas y nombres
 * propios) y se unen con su «y»: es lógica pura y determinista, no depende del modelo.
 */
import { INCLUSIONES } from '@/data/bot-ventas';
import type { ServicioConPrecio } from '@/data/precios';

export type IdiomaFrase = 'es' | 'en';

/**
 * Minúscula inicial, salvo que la primera palabra sea una sigla o un nombre propio. Una palabra con otra
 * mayúscula dentro (`WhatsApp`, `SEO`, `PayPal`) se deja igual; una con solo la inicial (`Botón`, `Carrito`) baja.
 */
export function aFrase(item: string): string {
  const limpio = item.trim();
  const primera = limpio.split(/\s+/)[0] ?? '';
  const soloInicial = /^\p{Lu}[^\p{Lu}]*$/u.test(primera);
  return soloInicial ? limpio.charAt(0).toLocaleLowerCase() + limpio.slice(1) : limpio;
}

/** «a, b y c». `ni` es la forma negativa: «a, b ni c» en español y «a, b, or c» en inglés. */
export function unirEnFrase(items: readonly string[], idioma: IdiomaFrase, conector: 'y' | 'ni' = 'y'): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  const ultimo = items[items.length - 1];
  const resto = items.slice(0, -1);
  if (idioma === 'en') {
    const palabra = conector === 'ni' ? 'or' : 'and';
    return resto.length === 1 ? `${resto[0]} ${palabra} ${ultimo}` : `${resto.join(', ')}, ${palabra} ${ultimo}`;
  }
  // «y» pasa a «e» ante «i» o «hi» que no sea diptongo («incluso», «hijos», pero no «hierro»).
  const palabra = conector === 'ni' ? 'ni' : /^h?i(?![aeo])/i.test(ultimo) ? 'e' : 'y';
  return `${resto.join(', ')} ${palabra} ${ultimo}`;
}

export interface FraseDeInclusiones {
  /** Las cosas destacadas de lo que incluye, para el mensaje de precio. */
  incluye: string;
  /** Todo lo que no incluye. */
  noIncluye: string;
}

/** `null` si el producto no tiene inclusiones definidas (las confirma Omar). */
export function fraseDeInclusiones(producto: ServicioConPrecio, idioma: IdiomaFrase): FraseDeInclusiones | null {
  const i = INCLUSIONES.find((x) => x.producto === producto);
  if (!i) return null;
  const fuente = idioma === 'en' ? i.en : i;
  const destacadas = i.destacadas.map((n) => aFrase(fuente.incluye[n]));
  return {
    incluye: unirEnFrase(destacadas, idioma),
    noIncluye: unirEnFrase(fuente.noIncluye.map(aFrase), idioma, 'ni'),
  };
}
