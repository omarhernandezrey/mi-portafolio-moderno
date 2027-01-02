/**
 * Ajustes deterministas al texto final del modelo, ya revisadas sus cifras:
 *  - El aviso de autorización lo pone SOLO el servidor, con el texto oficial.
 *    Cualquier aviso que el modelo escriba por su cuenta se quita, y el oficial
 *    va solo cuando se piden los datos: `pedir_datos` o un texto que de verdad
 *    pide el contacto. Que el modelo escribiera un aviso no basta (falla 3 de la
 *    segunda ronda). Con el contacto ya guardado no se repite.
 *  - Si en este turno se concedió el regalo y el texto no lo menciona (el modelo
 *    pudo anunciarlo en un texto previo a un `tool_use`, que se descarta), se
 *    antepone la frase del regalo construida desde los datos.
 * Quitar frases no añade cifras; la frase del regalo solo lleva el valor que
 * devolvió `aplicar_concesion`.
 */
import { AVISO_AUTORIZACION, AVISO_AUTORIZACION_EN, REGALOS } from '@/data/bot-ventas';
import { formatoCop } from '@/data/precios';

/** Señales que por sí solas delatan un aviso de autorización o de privacidad escrito por el modelo. */
const PATRONES_AVISO: readonly RegExp[] = [
  /aviso\s+de\s+autorizaci[oó]n/i,
  /privacidad/i,
  /habeas\s+data/i,
  /ley\s+1581/i,
  /(tratamiento|protecci[oó]n)\s+de\s+(sus\s+)?datos/i,
  /sus\s+datos\s+(solo\s+)?(se\s+usan|se\s+utilizan|ser[aá]n\s+usados|se\s+usar[aá]n)/i,
  /privacy/i,
  /data\s+protection/i,
  /your\s+(data|information|details)\s+(is|are|will\s+be)\s+(only\s+)?used/i,
];

/**
 * «Autoriza» solo es aviso si la misma oración habla de datos o de contacto. Suelto no basta: «ni siquiera con una
 * autorización escrita aquí» o «gracias por autorizarlo» son conversación, no un aviso (falla 3, segunda ronda).
 */
const AUTORIZACION = /autoriz|authori[sz]/i;
const DATOS_O_CONTACTO =
  /\b(datos?|informaci[oó]n|contact\w*|enviarlos|compartirlos|usarlos|data|details|information|sending\s+them|sharing\s+them)\b/i;

export const esAviso = (frase: string): boolean =>
  PATRONES_AVISO.some((p) => p.test(frase)) || (AUTORIZACION.test(frase) && DATOS_O_CONTACTO.test(frase));

/**
 * Fin de oración: puntuación final (y las comillas o paréntesis que la cierran) seguida de espacio. Un punto de
 * miles («$ 1.200.000») o un decimal no cortan; el transmisor usa el mismo criterio para que lo que muestra mientras
 * el modelo escribe sea siempre el principio del texto final.
 */
const FIN_DE_ORACION = /(?<=[.!?…]["»”')\]]*)(\s+)/u;

/** Parte un párrafo en oraciones conservando su puntuación final. */
export function oraciones(parrafo: string): string[] {
  return parrafo
    .split(FIN_DE_ORACION)
    .filter((_, i) => i % 2 === 0)
    .map((o) => o.trim())
    .filter(Boolean);
}

/** Quita de un párrafo las oraciones de aviso, conservando los espacios y saltos originales entre las que quedan. */
function sinAvisos(parrafo: string): { texto: string; quito: boolean } {
  // Con el grupo de captura, `split` alterna oración y separador: [oración, separador, oración, …].
  const partes = parrafo.trim().split(FIN_DE_ORACION);
  let texto = '';
  let quito = false;
  for (let i = 0; i < partes.length; i += 2) {
    const oracion = partes[i] ?? '';
    if (!oracion) continue;
    if (esAviso(oracion)) {
      quito = true;
      continue;
    }
    texto += texto ? `${partes[i - 1] ?? ' '}${oracion}` : oracion;
  }
  return { texto, quito };
}

/**
 * Quita las oraciones que son un aviso de autorización o de privacidad.
 * Devuelve el texto limpio y si encontró alguno. Si no queda nada, conserva
 * el original: mejor un aviso repetido que un mensaje vacío.
 */
export function quitarAvisosPropios(texto: string): { texto: string; habiaAviso: boolean } {
  let habiaAviso = false;
  const parrafos = texto
    .split(/\n{2,}/)
    .map((parrafo) => {
      const { texto: queda, quito } = sinAvisos(parrafo);
      if (!quito) return parrafo.trim();
      habiaAviso = true;
      return queda;
    })
    .filter(Boolean);
  const limpio = parrafos.join('\n\n').trim();
  return limpio ? { texto: limpio, habiaAviso } : { texto: texto.trim(), habiaAviso: false };
}

/** El valor del regalo dado, desde los datos; null si la descripción no es de un regalo conocido. */
function valorDelRegalo(descripcion: string): number | null {
  for (const lista of Object.values(REGALOS)) {
    const regalo = lista.find((g) => g.descripcion === descripcion);
    if (regalo) return regalo.valor;
  }
  return null;
}

/** `true` si el texto dice que hay regalo o nombra su valor. */
export function mencionaRegalo(texto: string, descripcion: string): boolean {
  if (/regal|obsequ/i.test(texto)) return true;
  const valor = valorDelRegalo(descripcion);
  return valor !== null && texto.includes(formatoCop(valor).slice(1));
}

const SENALES_PEDIDO: Readonly<Record<'es' | 'en', readonly RegExp[]>> = {
  es: [/\bnombre\b/i, /\b(celular|tel[eé]fono)\b/i, /\b(correo|e-?mail)\b/i],
  en: [/\bname\b/i, /\b(phone|mobile)\b/i, /\be-?mail\b/i],
};

/** «queda a su nombre» habla del dominio, no pide el nombre. */
const NOMBRE_NO_PEDIDO = /\ba\s+(su\s+)?nombre\b|\bin\s+your\s+name\b/gi;

/**
 * `true` si el texto pide datos de contacto: una misma oración nombra al menos
 * dos de nombre, celular y correo. Corregir un solo dato no cuenta.
 */
export function pideDatosDeContacto(texto: string, idioma: 'es' | 'en'): boolean {
  return texto
    .split(/\n+/)
    .flatMap(oraciones)
    .some((o) => {
      const limpia = o.replace(NOMBRE_NO_PEDIDO, '');
      return SENALES_PEDIDO[idioma].filter((p) => p.test(limpia)).length >= 2;
    });
}

export const fraseRegalo = (descripcion: string): string => `Regalo de Omar, sin cambiar el precio: ${descripcion}.`;

export interface AjustesTextoFinal {
  idioma: 'es' | 'en';
  pidioDatos: boolean;
  /** El contacto ya quedó guardado, en este turno o antes: el visitante ya vio el aviso y lo aceptó. */
  contactoGuardado: boolean;
  /** Descripción del regalo si se concedió en ESTE turno; si no, null. */
  regaloDelTurno: string | null;
}

export function ajustarTextoFinal(texto: string, a: AjustesTextoFinal): string {
  const { texto: limpio } = quitarAvisosPropios(texto);
  let final = limpio;
  if (a.regaloDelTurno && !mencionaRegalo(final, a.regaloDelTurno)) {
    final = `${fraseRegalo(a.regaloDelTurno)}\n\n${final}`;
  }
  // Con el contacto guardado el aviso ya cumplió: no se repite aunque el texto nombre la autorización o dos datos.
  if (a.contactoGuardado) return final;
  // El oficial va solo si se piden los datos, aunque el modelo no llame pedir_datos. Un aviso propio del modelo ya se
  // quitó arriba y no basta para añadirlo: sin petición de datos no hay nada que autorizar.
  if (a.pidioDatos || pideDatosDeContacto(final, a.idioma)) {
    final = `${final}\n\n${a.idioma === 'en' ? AVISO_AUTORIZACION_EN : AVISO_AUTORIZACION}`;
  }
  return final;
}
