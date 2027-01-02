/**
 * ¿Quien escribe al bot es Omar con su sesión del panel?
 *
 * Sus pruebas en producción gastaban el cupo de conversaciones de su IP y le llegaban como avisos de clientes
 * (falla 2 de la segunda ronda). Una conversación que empieza con la sesión del dueño se marca de prueba.
 *
 * Lo decide solo el servidor: sin la cookie de sesión de Supabase no se pregunta nada (un visitante no paga ni un
 * milisegundo), y con ella manda la verificación completa del panel (rol `owner` con MFA). Ante cualquier fallo o
 * demora, la conversación es de visitante: el criterio conservador es aplicar el cupo, no saltárselo.
 */

/** Cookie de sesión de `@supabase/ssr` (`sb-<proyecto>-auth-token`, partida en `.0`, `.1`… si es larga). */
const COOKIE_SESION = /(?:^|;\s*)sb-[^=;\s]+-auth-token(?:\.\d+)?=/u;

export function tieneCookieDeSesion(cookie: string | null | undefined): boolean {
  return typeof cookie === 'string' && COOKIE_SESION.test(cookie);
}

/**
 * Devuelve `(req) => Promise<boolean>`. `verificar` es la comprobación real del panel (en la ruta,
 * `requireAdmin('owner')`); solo se llama si la petición trae la cookie de sesión. Nunca lanza.
 */
export function crearDetectorDueno(verificar: () => Promise<boolean>, plazoMs = 1500): (req: Request) => Promise<boolean> {
  return async (req) => {
    if (!tieneCookieDeSesion(req.headers.get('cookie'))) return false;
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    const vencido = new Promise<false>((resolver) => {
      temporizador = setTimeout(() => resolver(false), plazoMs);
    });
    try {
      return (await Promise.race([verificar().then((ok) => ok === true), vencido])) === true;
    } catch {
      return false;
    } finally {
      clearTimeout(temporizador);
    }
  };
}
