/**
 * Resumen de la cotización de una conversación, construido solo con datos
 * guardados (nunca con texto del modelo): servicio y precio, regalo, última
 * oferta, temperatura e idioma. Va a `conversations.summary`, a las notas del
 * lead y al aviso de Telegram.
 */
import { NOMBRE_SERVICIO } from '@/data/bot-ventas';
import { formatoCop, type ServicioConPrecio } from '@/data/precios';
import type { ConversacionBot } from '@/lib/bot/repositorio';

export const NOMBRE_TEMPERATURA: Readonly<Record<ConversacionBot['temperature'], string>> = {
  cold: 'fría',
  warm: 'tibia',
  hot: 'caliente',
};

export function nombreServicio(clave: string | null): string | null {
  if (!clave) return null;
  return NOMBRE_SERVICIO[clave as ServicioConPrecio] ?? clave;
}

/** Precio vigente en COP formateado: la última oferta si se dio; si no, la cotización; null sin precio. */
export function precioVigente(conv: ConversacionBot): string | null {
  const cop = conv.discountGivenAt && conv.discountPriceCop ? conv.discountPriceCop : conv.quotedPriceCop;
  return cop ? formatoCop(cop) : null;
}

/** Líneas del resumen, en orden fijo. */
export function lineasResumen(conv: ConversacionBot): string[] {
  const servicio = nombreServicio(conv.quotedService);
  return [
    servicio
      ? `Servicio cotizado: ${servicio}${conv.quotedPriceCop ? ` (${formatoCop(conv.quotedPriceCop)})` : ''}`
      : 'Sin cotización',
    conv.giftDescription ? `Regalo: ${conv.giftDescription}` : null,
    conv.discountGivenAt && conv.discountPriceCop ? `Última oferta: ${formatoCop(conv.discountPriceCop)}` : null,
    `Temperatura: ${NOMBRE_TEMPERATURA[conv.temperature] ?? conv.temperature}`,
    `Idioma: ${conv.idioma}`,
  ].filter((l): l is string => l !== null);
}

export function resumenCotizacion(conv: ConversacionBot): string {
  return `${lineasResumen(conv).join('. ')}.`;
}
