import type { FuenteLead } from '@/lib/bot/estado';

/**
 * Tipado como `Record<FuenteLead, string>` a propósito: añadir una fuente nueva
 * a la base sin darle etiqueta rompe el typecheck en vez de colarse como código crudo.
 */
const ETIQUETAS_ORIGEN: Record<FuenteLead, string> = {
  sales_bot: 'Robot de ventas',
  contact_form: 'Formulario',
  budget_calculator: 'Calculadora',
  chatbot: 'Chat anterior',
  manual: 'Manual',
};

export function etiquetaOrigenLead(source: string | null | undefined): string {
  if (!source) return 'Sin dato';
  // Un valor fuera del mapa se muestra tal cual: no se inventa etiqueta ni se oculta la deriva.
  return Object.prototype.hasOwnProperty.call(ETIQUETAS_ORIGEN, source)
    ? ETIQUETAS_ORIGEN[source as FuenteLead]
    : source;
}
