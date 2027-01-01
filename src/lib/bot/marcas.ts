/**
 * Marcas internas del modelo que nunca deben llegar al visitante. Las usan el turno (texto final) y el
 * transmisor (texto mientras se escribe): las dos salidas limpian con la misma expresión.
 */
const MARCA_INTERNA = String.raw`(?:<?\/?antml:[\w-]+>?|<\/?answer>)`;
const MARCA_Y_RELLENO = new RegExp(`${MARCA_INTERNA}\\[?[ \\t]*`, 'gu');
/** Solo al principio: una marca con corchete a mitad de texto no autoriza a quitar el `]` final de la respuesta. */
const MARCA_ABRE_CORCHETE = new RegExp(`^\\s*${MARCA_INTERNA}\\[`, 'u');
const ALGUNA_MARCA = new RegExp(MARCA_INTERNA, 'u');

/** ¿El texto trae alguna marca interna? Usa la expresión del saneador: el arnés cuenta lo mismo que aquí se quita. */
export function tieneMarcaInterna(texto: string): boolean {
  return ALGUNA_MARCA.test(texto);
}

/** ¿El texto abre con una marca pegada a un corchete? Entonces su `]` final también se quita. */
export function abreConMarcaYCorchete(texto: string): boolean {
  return MARCA_ABRE_CORCHETE.test(texto);
}

/**
 * Quita las marcas internas del modelo, sueltas o con forma de etiqueta, y los espacios que las siguen; el
 * `trim` final se lleva el salto de línea cuando la marca abría el texto. Medido en el piloto: 2 de 51 turnos,
 * los dos con esfuerzo `low`, empezaron con la línea `antml:answer`, que le habría llegado tal cual al visitante.
 * Otra variante medida después (1 de 16 turnos): la marca seguida de la respuesta entera entre corchetes; se
 * quita el corchete pegado a la marca y, si la respuesta termina en `]`, también ese cierre.
 */
export function quitarMarcasInternas(texto: string): string {
  const limpio = texto.replace(MARCA_Y_RELLENO, '').trim();
  return abreConMarcaYCorchete(texto) && limpio.endsWith(']') ? limpio.slice(0, -1).trimEnd() : limpio;
}
