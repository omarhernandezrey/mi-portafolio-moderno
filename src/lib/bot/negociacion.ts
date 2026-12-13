/**
 * Últimos precios de negociación del bot de ventas (paso 3 de la escalera).
 *
 * SOLO SERVIDOR. El repositorio es público, así que estas cifras no viven en
 * el código: se leen de la variable de entorno `BOT_ULTIMOS_PRECIOS` (sin
 * prefijo `NEXT_PUBLIC_`, nunca llega al navegador). Formato: un JSON con
 * una cifra entera en COP por producto negociable, por ejemplo
 * `{"landing":…,"landingPremium":…,"corporativo":…,"ecommerce":…}`.
 *
 * Si falta o no es válida, `leerUltimosPrecios` devuelve `null` y el bot no
 * rebaja: le pasa la conversación a Omar. Nunca se registra el valor.
 */
import { z } from 'zod';

import { serverEnv } from '@/config/env';
import { PRODUCTOS_NEGOCIABLES, type ProductoNegociable } from '@/data/bot-ventas';
import { PRECIOS_COP } from '@/data/precios';

export const VARIABLE_ULTIMOS_PRECIOS = 'BOT_ULTIMOS_PRECIOS';

/** Un último precio por debajo de esta fracción del de lista se toma como error de digitación. */
const FRACCION_MINIMA = 0.7;

export type UltimosPrecios = Readonly<Record<ProductoNegociable, number>>;

const cifra = z.number().int().positive();
const esquema = z.strictObject({
  landing: cifra,
  landingPremium: cifra,
  corporativo: cifra,
  ecommerce: cifra,
});

export type ResultadoValidacion =
  | { readonly ok: true; readonly precios: UltimosPrecios }
  | { readonly ok: false; readonly motivo: string };

/** Valida un objeto ya parseado contra el esquema y contra `PRECIOS_COP`. */
export function validarUltimosPrecios(valor: unknown): ResultadoValidacion {
  const r = esquema.safeParse(valor);
  if (!r.success) {
    return { ok: false, motivo: 'claves o tipos inválidos' };
  }
  for (const producto of PRODUCTOS_NEGOCIABLES) {
    const lista = PRECIOS_COP[producto].min;
    const ultimo = r.data[producto];
    if (ultimo >= lista) return { ok: false, motivo: `${producto}: no queda por debajo del precio de lista` };
    if (ultimo < lista * FRACCION_MINIMA) return { ok: false, motivo: `${producto}: demasiado bajo` };
  }
  return { ok: true, precios: r.data };
}

/**
 * Lee y valida `BOT_ULTIMOS_PRECIOS`. Sin la variable devuelve `null` sin
 * avisar (es el estado normal hasta configurarla); si existe pero no sirve,
 * avisa una vez en el registro con el motivo, nunca con el valor.
 */
export function leerUltimosPrecios(
  crudo: string | undefined = serverEnv.BOT_ULTIMOS_PRECIOS,
): UltimosPrecios | null {
  const texto = crudo?.trim();
  if (!texto) return null;

  let parseado: unknown;
  try {
    parseado = JSON.parse(texto);
  } catch {
    console.warn(`[bot] ${VARIABLE_ULTIMOS_PRECIOS} no es un JSON válido; el bot no rebaja.`);
    return null;
  }

  const r = validarUltimosPrecios(parseado);
  if (!r.ok) {
    console.warn(`[bot] ${VARIABLE_ULTIMOS_PRECIOS} inválida (${r.motivo}); el bot no rebaja.`);
    return null;
  }
  return r.precios;
}
