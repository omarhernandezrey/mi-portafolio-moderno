/**
 * Falla 2 (segunda ronda), lado del panel y de la base: una conversación de prueba (la abrió Omar con su sesión)
 * sigue en la bandeja con la etiqueta «Prueba», pero no suma a la campana de no leídas ni a los indicadores
 * del mes. La migración añade `conversations.is_test` y la excluye del conteo en la base.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { cargarKpis, contarNoLeidas, listarConversaciones, listarNoLeidasRecientes } from '@/lib/bot/admin';
import { VARIANTE_BOT } from '@/lib/bot/estado';
import { crearDbAdminFalsa, type Fila, type Tablas } from '../helpers/dbBotAdmin';

const ID_REAL = '11111111-1111-4111-8111-111111111111';
const ID_PRUEBA = '22222222-2222-4222-8222-222222222222';

const conv = (id: string, extra: Fila = {}): Fila => ({
  id,
  session_id: `s-${id}`,
  variant: VARIANTE_BOT,
  language: 'es',
  bot_status: 'open',
  temperature: 'cold',
  business_type: null,
  read_at: null,
  created_at: '2026-03-10T10:00:00.000Z',
  updated_at: '2026-03-10T10:00:00.000Z',
  last_activity_at: '2026-03-10T10:00:00.000Z',
  visitor_name: null,
  visitor_phone: null,
  visitor_email: null,
  quoted_service: null,
  ...extra,
});

const tablas = (): Tablas => ({
  conversations: [
    conv(ID_REAL, { quoted_service: 'landing' }),
    conv(ID_PRUEBA, { is_test: true, quoted_service: 'landing', bot_status: 'with_contact', visitor_name: 'Omar' }),
  ],
  messages: [
    { conversation_id: ID_REAL, role: 'user', content: 'Hola', created_at: '2026-03-10T10:00:00.000Z' },
    { conversation_id: ID_PRUEBA, role: 'user', content: 'Prueba', created_at: '2026-03-10T10:05:00.000Z' },
  ],
});

describe('el panel y las conversaciones de prueba', () => {
  it('la campana no cuenta ni enumera las de prueba', async () => {
    const db = crearDbAdminFalsa(tablas());
    expect(await contarNoLeidas(db)).toBe(1);
    expect((await listarNoLeidasRecientes(db, 10)).map((c) => c.id)).toEqual([ID_REAL]);
  });

  it('la bandeja las sigue mostrando, marcadas y nunca como no leídas', async () => {
    const r = await listarConversaciones(crearDbAdminFalsa(tablas()), { pagina: 1, porPagina: 25 });
    const prueba = r.filas.find((f) => f.id === ID_PRUEBA);
    const real = r.filas.find((f) => f.id === ID_REAL);
    expect(prueba).toMatchObject({ esPrueba: true, noLeida: false });
    expect(real?.esPrueba).toBeFalsy();
    expect(real?.noLeida).toBe(true);
    expect(r.noLeidas).toBe(1);
  });

  it('los indicadores del mes no las cuentan', async () => {
    const k = await cargarKpis(crearDbAdminFalsa(tablas()), new Date('2026-03-15T15:00:00.000Z'));
    expect(k.conversaciones.valor).toBe(1);
    expect(k.conDatos.valor).toBe(0);
    expect(k.cotizaciones.valor).toBe(1);
  });
});

describe('migración 20270102_bot_conversacion_prueba.sql', () => {
  const raiz = join(__dirname, '..', '..');
  const sinComentarios = (t: string) => t.replace(/--.*$/gm, '');
  const sql = sinComentarios(
    readFileSync(join(raiz, 'supabase', 'migrations', '20270102_bot_conversacion_prueba.sql'), 'utf8'),
  ).toLowerCase();
  const tipos = readFileSync(join(raiz, 'src', 'types', 'database.types.ts'), 'utf8');

  it('añade is_test idempotente, no nula y falsa por defecto (las filas de hoy quedan como reales)', () => {
    expect(sql).toMatch(/alter table public\.conversations\s+add column if not exists is_test boolean not null default false;/);
  });

  it('bot_conteos_mes excluye las de prueba y conserva sus reglas y permisos', () => {
    const f = sql.match(/create or replace function public\.bot_conteos_mes\(([\s\S]*?)\$\$;/)?.[1] ?? '';
    expect(f).toContain(`c.variant = '${VARIANTE_BOT}'`);
    expect(f).toContain('and not c.is_test');
    expect(f).toContain("c.bot_status = 'with_contact'");
    expect(f).toMatch(/c\.created_at >= p_desde\s+and \(p_hasta is null or c\.created_at < p_hasta\)/);
    expect(f).toMatch(/set search_path = ''/);
    expect(f).not.toMatch(/security definer/);
    expect(sql).toMatch(/revoke all on function public\.bot_conteos_mes\(timestamptz, timestamptz\) from public, anon, authenticated;/);
    expect(sql).toMatch(/grant execute on function public\.bot_conteos_mes\(timestamptz, timestamptz\) to service_role;/);
  });

  it('recarga el esquema de la API y no borra datos', () => {
    expect(sql).toContain("notify pgrst, 'reload schema';");
    expect(sql).not.toMatch(/\b(delete from|truncate|drop table|drop column)\b/);
  });

  it('database.types.ts conoce la columna en conversations', () => {
    const bloque = tipos.match(/\n      conversations: \{([\s\S]*?)\n        Relationships:/)?.[1] ?? '';
    expect(bloque.match(/\bis_test\??: boolean/g)).toHaveLength(3);
  });
});
