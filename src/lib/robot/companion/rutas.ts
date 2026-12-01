/**
 * Rutas donde no vuela el robot acompañante: el panel (`/admin`, sin prefijo de idioma)
 * y el banco de pruebas, que ya tiene su propio robot.
 */
const SIN_COMPANERO = [/^\/admin(?:\/|$)/, /^\/(?:(?:es|en)\/)?robot-lab(?:\/|$)/] as const;

export function rutaSinCompanero(ruta: string | null | undefined): boolean {
  const r = ruta ?? '';
  return SIN_COMPANERO.some((patron) => patron.test(r));
}

/** El panel de administración: ahí no hay ni robot ni botón de contacto. */
export function esRutaAdmin(ruta: string | null | undefined): boolean {
  return (ruta ?? '').startsWith('/admin');
}
