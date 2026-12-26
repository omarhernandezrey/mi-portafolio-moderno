/** Fecha y hora en Bogotá, corta: «13 dic., 4:05 p. m.». */
export function fechaHora(valor: string | null): string {
  if (!valor) return 'Sin fecha';
  return new Date(valor).toLocaleString('es-CO', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}
