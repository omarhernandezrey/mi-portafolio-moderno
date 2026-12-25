/** Formato compartido por las gráficas del panel: es-CO, sin dependencias. */
const MESES_CORTOS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'] as const;
const MESES_LARGOS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
] as const;

const LOCALE = 'es-CO';

export function fechaCorta(fecha: string): string {
  const [, mes, dia] = fecha.split('-').map(Number);
  return `${dia} ${MESES_CORTOS[mes - 1] ?? ''}`.trim();
}

export function fechaLarga(fecha: string): string {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  return `${dia} de ${MESES_LARGOS[mes - 1] ?? ''} de ${anio}`;
}

/** Mes de una fecha `AAAA-MM-DD`: «dic»; con `conAnio`, «dic 2026» (año completo: «dic 26» se lee como un día). */
export function mesCorto(fecha: string, conAnio = false): string {
  const [anio, mes] = fecha.split('-').map(Number);
  const nombre = MESES_CORTOS[mes - 1] ?? '';
  return conAnio ? `${nombre} ${anio}` : nombre;
}

/** Mes de una fecha `AAAA-MM-DD` con su año: «diciembre de 2026». */
export function mesLargo(fecha: string): string {
  const [anio, mes] = fecha.split('-').map(Number);
  return `${MESES_LARGOS[mes - 1] ?? ''} de ${anio}`;
}

export function entero(n: number): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 0 }).format(Math.round(n));
}

export function decimal(n: number, digitos = 1): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: digitos, minimumFractionDigits: digitos }).format(n);
}

/** Id apto para `url(#id)`: `useId` devuelve caracteres que no valen en una referencia SVG. */
export function idSvg(base: string, sufijo: string): string {
  return `${base.replace(/[^a-zA-Z0-9]/g, '')}-${sufijo}`;
}
