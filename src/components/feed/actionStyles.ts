/**
 * Botón de la fila de acciones de una publicación (reaccionar, comentar,
 * compartir): objetivo de 44px, icono + etiqueta. El estado activo
 * (`data-active`) se distingue por borde y peso, no solo por color.
 */
export const FEED_ACTION_CLASS =
  "inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-field border border-transparent px-2.5 py-2 text-sm font-semibold text-[color:var(--site-ink-soft)] no-underline transition-colors duration-base ease-out-expo hover:border-[color:var(--site-line-strong)] hover:text-[color:var(--text-color)] disabled:cursor-not-allowed disabled:opacity-60 data-[active=true]:border-[color:var(--site-line-strong)] data-[active=true]:bg-[color:var(--site-surface)] data-[active=true]:text-[color:var(--text-color)]";

/** Hora relativa compartida por publicaciones y comentarios. */
export function relativeTime(iso: string, locale: string): string {
  const date = new Date(iso);
  const diffMs = date.getTime() - Date.now();
  const diffMin = Math.round(diffMs / 60000);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, "minute");
  const diffH = Math.round(diffMin / 60);
  if (Math.abs(diffH) < 24) return rtf.format(diffH, "hour");
  const diffD = Math.round(diffH / 24);
  if (Math.abs(diffD) < 30) return rtf.format(diffD, "day");
  const diffMonth = Math.round(diffD / 30);
  if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, "month");
  // Más de un año: una cuenta de "hace N años" pierde sentido para
  // contenido histórico con fecha estimada — se muestra la fecha absoluta.
  return date.toLocaleDateString(locale, { month: "short", year: "numeric" });
}
