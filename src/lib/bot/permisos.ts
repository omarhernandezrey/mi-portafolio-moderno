/**
 * Cómo se lee el resultado de un intento con la clave anónima contra las
 * tablas del bot (`npm run db:permisos`).
 */

/** Código de Postgres `insufficient_privilege`; PostgREST lo devuelve tal cual. */
export const CODIGO_SIN_PERMISO = '42501';

export interface Intento {
  readonly error: { readonly code?: string } | null;
  readonly filas: number;
}

/**
 * Bloqueado = Postgres negó el permiso (42501). Es lo único que prueba que
 * la migración revocó el privilegio: un resultado sin filas sale igual con
 * solo RLS, y un UPDATE o DELETE sobre un id inexistente también da 0 filas
 * con el permiso abierto. Cualquier otro error (red, restricción, esquema)
 * tampoco prueba nada. Todo eso cuenta como fallo.
 */
export function intentoBloqueado({ error }: Intento): boolean {
  return error?.code === CODIGO_SIN_PERMISO;
}
