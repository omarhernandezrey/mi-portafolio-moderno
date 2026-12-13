/**
 * Interruptor del bot en `bot_settings` (una fila, `id = true`).
 *
 * Solo el servidor lo toca, con la clave de servicio. Leer falla seguro: sin
 * fila, con error de la base o con cualquier excepción el bot cuenta como
 * APAGADO y responde el respaldo. Escribir lanza un error sin detalle de la
 * base (la ruta responde 500 genérico).
 *
 * Los registros no llevan datos personales: solo el código del error.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

type Db = SupabaseClient;

export async function leerInterruptor(db: Db): Promise<boolean> {
  try {
    const { data, error } = await db.from('bot_settings').select('enabled').eq('id', true).maybeSingle();
    if (error) {
      console.error(`[bot] interruptor: no se pudo leer (${error.code ?? 'error'})`);
      return false;
    }
    return (data as { enabled?: unknown } | null)?.enabled === true;
  } catch (error) {
    console.error(`[bot] interruptor: no se pudo leer (${error instanceof Error ? error.name : 'error'})`);
    return false;
  }
}

/** Cuánto dura la lectura del interruptor en memoria (por instancia del servidor). */
export const TTL_INTERRUPTOR_MS = 5_000;

/**
 * Envuelve `leer` con una caché en memoria de `ttlMs`: el chat público no
 * consulta `bot_settings` en cada mensaje, y apagar el bot desde el admin
 * tarda como mucho `ttlMs` en notarse (en esa instancia, al instante, porque
 * `invalidar` se llama al guardar). Dos mensajes simultáneos con la caché
 * vencida comparten una sola lectura.
 */
export function conCacheCorta(
  leer: () => Promise<boolean>,
  ttlMs: number = TTL_INTERRUPTOR_MS,
  ahora: () => number = Date.now,
): { leer: () => Promise<boolean>; invalidar: () => void } {
  let valor: { enabled: boolean; hasta: number } | null = null;
  let enCurso: Promise<boolean> | null = null;
  return {
    leer: () => {
      if (valor && ahora() < valor.hasta) return Promise.resolve(valor.enabled);
      enCurso ??= leer()
        .then((enabled) => {
          valor = { enabled, hasta: ahora() + ttlMs };
          return enabled;
        })
        .finally(() => {
          enCurso = null;
        });
      return enCurso;
    },
    invalidar: () => {
      valor = null;
    },
  };
}

/** Enciende o apaga el bot. `userId` es quien lo hizo (auth.users.id). */
export async function guardarInterruptor(db: Db, enabled: boolean, userId: string | null): Promise<void> {
  const { error } = await db
    .from('bot_settings')
    .upsert({ id: true, enabled, updated_at: new Date().toISOString(), updated_by: userId }, { onConflict: 'id' });
  if (error) throw new Error(`bot-db guardarInterruptor: ${error.code ?? 'error'}`);
}
