/**
 * Única fuente de las cifras de perfil que se muestran en el sitio.
 *
 * Son las cifras conservadoras: lo que se puede sostener hoy. Portada,
 * servicios, blog, sobre mí y FAQ las leen de aquí; nadie las escribe a mano.
 * Los JSON de `src/locales` no importan TS, así que su texto se deja tal cual
 * y una prueba (`__tests__/unit/cifras-una-fuente.test.ts`) vigila que coincida.
 *
 * Las inclusiones de un plan («respuesta en 24h» en mantenimiento) no son
 * cifras de perfil y viven en `src/data/servicios.ts`.
 */

export type LocaleCifras = 'es' | 'en';

export const CIFRAS = {
  /** Años de experiencia como desarrollador. */
  aniosExperiencia: 3,
  /** Proyectos destacados en GitHub (no el total entregado). */
  proyectosDestacados: 6,
  /** Tiempo máximo de respuesta a una consulta, en horas. */
  respuestaHoras: 24,
} as const;

const en = (locale: LocaleCifras): boolean => locale === 'en';

/** «3+ años» / «3+ years». */
export function aniosMas(locale: LocaleCifras): string {
  return `${CIFRAS.aniosExperiencia}+ ${en(locale) ? 'years' : 'años'}`;
}

/** «más de 3 años» / «more than 3 years». */
export function masDeAnios(locale: LocaleCifras): string {
  return en(locale)
    ? `more than ${CIFRAS.aniosExperiencia} years`
    : `más de ${CIFRAS.aniosExperiencia} años`;
}

/** «Más de 3 años» / «More than 3 years», para inicio de frase. */
export function masDeAniosInicial(locale: LocaleCifras): string {
  const texto = masDeAnios(locale);
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** «6+ destacados» / «6+ featured». */
export function destacadosMas(locale: LocaleCifras): string {
  return `${CIFRAS.proyectosDestacados}+ ${en(locale) ? 'featured' : 'destacados'}`;
}

/** «6+ destacados en GitHub» / «6+ featured on GitHub». */
export function destacadosEnGitHub(locale: LocaleCifras): string {
  return `${destacadosMas(locale)} ${en(locale) ? 'on' : 'en'} GitHub`;
}

/** «< 24h». */
export function respuestaMenosDe(_locale: LocaleCifras): string {
  return `< ${CIFRAS.respuestaHoras}h`;
}
