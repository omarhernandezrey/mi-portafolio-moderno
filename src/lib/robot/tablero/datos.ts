import { ActividadSchema, type Actividad } from './esquema';

export const RUTA_ACTIVIDAD = '/api/robot/actividad';

/**
 * Pide la actividad una sola vez. Cualquier fallo (red, 5xx, JSON roto, esquema distinto) devuelve
 * `null`: el tablero dibuja entonces un estado vacío neutro, jamás una curva de relleno.
 */
export async function cargarActividad(
  senal?: AbortSignal,
  pedir: typeof fetch = fetch,
): Promise<Actividad | null> {
  try {
    const res = await pedir(RUTA_ACTIVIDAD, { signal: senal, headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const parsed = ActividadSchema.safeParse(await res.json());
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
