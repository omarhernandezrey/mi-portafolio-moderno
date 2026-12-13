/**
 * Prueba en vivo de permisos de las tablas del bot de ventas (fase 3 de 7).
 *
 * Se conecta a Supabase con la clave ANÓNIMA —la misma que ve cualquier
 * navegador— e intenta leer, insertar, actualizar y borrar en `conversations`,
 * `messages` y `leads`. Cada intento debe recibir «permission denied» (42501):
 * RLS sola no basta, también tiene que estar revocado el privilegio. Imprime
 * solo tabla, operación y OK/FALLA: nunca datos ni claves.
 *
 *   npm run db:permisos
 *
 * No puede escribir aunque el permiso estuviera abierto: el INSERT lleva un
 * valor que viola un CHECK o un NOT NULL, y UPDATE/DELETE apuntan a un id que
 * no existe.
 */
import { createClient } from '@supabase/supabase-js';

import { TABLAS_BOT, type TablaBot } from '../src/lib/bot/estado';
import { intentoBloqueado, type Intento } from '../src/lib/bot/permisos';

const ID_INEXISTENTE = '00000000-0000-0000-0000-000000000000';

/** Fila que nunca entra: rompe un CHECK o un NOT NULL de cada tabla. */
const FILA_IMPOSIBLE: Record<TablaBot, Record<string, unknown>> = {
  conversations: { session_id: null },
  messages: { role: '__prueba_permisos__', content: 'x' },
  leads: { status: '__prueba_permisos__' },
};

/** Columna de texto que se intenta tocar en el UPDATE. */
const COLUMNA_TEXTO: Record<TablaBot, string> = {
  conversations: 'summary',
  messages: 'content',
  leads: 'notes',
};

type Resultado = { error: { code?: string } | null; data: unknown[] | null };
const aIntento = ({ error, data }: Resultado): Intento => ({ error, filas: data?.length ?? 0 });

async function main(): Promise<void> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const claveAnonima = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !claveAnonima) {
    console.error('Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local.');
    process.exit(2);
  }

  const db = createClient(url, claveAnonima, { auth: { persistSession: false } });
  let fallas = 0;

  for (const tabla of TABLAS_BOT) {
    const operaciones: Record<string, () => PromiseLike<Resultado>> = {
      select: () => db.from(tabla).select('id').limit(1),
      insert: () => db.from(tabla).insert(FILA_IMPOSIBLE[tabla]).select('id'),
      update: () =>
        db.from(tabla).update({ [COLUMNA_TEXTO[tabla]]: 'x' }).eq('id', ID_INEXISTENTE).select('id'),
      delete: () => db.from(tabla).delete().eq('id', ID_INEXISTENTE).select('id'),
    };

    for (const [operacion, ejecutar] of Object.entries(operaciones)) {
      const intento = aIntento(await ejecutar());
      const ok = intentoBloqueado(intento);
      if (!ok) fallas++;
      const detalle = ok ? '' : ` (código ${intento.error?.code ?? 'ninguno'}, filas ${intento.filas})`;
      console.log(`${tabla.padEnd(14)} ${operacion.padEnd(7)} ${ok ? 'OK' : 'FALLA'}${detalle}`);
    }
  }

  console.log(fallas === 0 ? '\nTodo bloqueado para la clave anónima.' : `\n${fallas} intento(s) sin bloquear.`);
  process.exit(fallas === 0 ? 0 : 1);
}

main().catch((e: unknown) => {
  console.error('Error inesperado:', e instanceof Error ? e.message : 'desconocido');
  process.exit(2);
});
