/**
 * Fase 3 de 7 del bot de ventas: la base de datos.
 *
 * Criterio de cierre (9.16): «nadie anónimo puede leer y las pruebas de
 * permisos pasan». Este archivo es la parte estática de esas pruebas: parsea
 * la migración y comprueba permisos, idempotencia, que los CHECK coincidan con
 * las constantes de TypeScript y que los tipos generados tengan cada columna.
 * La parte en vivo, contra Supabase real con la clave anónima, es
 * `npm run db:permisos` (`scripts/db-permisos-bot.ts`).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  DISPOSITIVOS,
  ESTADOS_CONVERSACION,
  FUENTE_LEAD_BOT,
  FUENTES_LEAD,
  TABLAS_BOT,
  TEMPERATURAS,
} from '@/lib/bot/estado';
import { intentoBloqueado } from '@/lib/bot/permisos';

const raiz = join(__dirname, '..', '..');
const sinComentarios = (texto: string) => texto.replace(/--.*$/gm, '');

const sql = sinComentarios(
  readFileSync(join(raiz, 'supabase', 'migrations', '20261212_bot_ventas.sql'), 'utf8'),
).toLowerCase();
const tipos = readFileSync(join(raiz, 'src', 'types', 'database.types.ts'), 'utf8');

/** Columnas que la migración añade, por tabla. */
const COLUMNAS_NUEVAS = {
  conversations: [
    'bot_status',
    'temperature',
    'business_type',
    'start_page',
    'referrer',
    'device',
    'ip_hash',
    'quoted_service',
    'quoted_price_cop',
    'gift_description',
    'gift_given_at',
    'discount_price_cop',
    'discount_given_at',
    'tokens_in',
    'tokens_out',
    'cost_usd',
    'read_at',
  ],
  messages: ['model', 'tokens_in', 'tokens_out', 'cost_usd'],
  leads: ['consent_at'],
} as const satisfies Record<(typeof TABLAS_BOT)[number], readonly string[]>;

const sentencias = sql
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean);

function columnasAnadidas(tabla: string): string[] {
  return sentencias
    .filter((s) => s.startsWith(`alter table public.${tabla}`))
    .flatMap((s) => [...s.matchAll(/add column if not exists (\w+)/g)].map((m) => m[1]));
}

function valoresDelCheck(columna: string): string[] {
  const m = sql.match(new RegExp(`check \\(${columna} in \\(([^)]*)\\)\\)`));
  if (!m) throw new Error(`No hay CHECK de lista para ${columna}`);
  return [...m[1].matchAll(/'([^']+)'/g)].map((v) => v[1]);
}

function columnasDelRow(tabla: string): string[] {
  const m = tipos.match(new RegExp(`\\n      ${tabla}: \\{\\n        Row: \\{\\n([\\s\\S]*?)\\n        \\}`));
  if (!m) throw new Error(`No está la tabla ${tabla} en database.types.ts`);
  return [...m[1].matchAll(/^\s+(\w+):/gm)].map((c) => c[1]);
}

describe('migración 20261212_bot_ventas: permisos', () => {
  it.each(TABLAS_BOT)('%s queda con RLS activo', (tabla) => {
    expect(sql).toContain(`alter table public.${tabla} enable row level security`);
  });

  it('revoca todo a anon y authenticated en las tres tablas', () => {
    const m = sql.match(/revoke all on table\s+([\s\S]*?)\s+from public, anon, authenticated/);
    expect(m).not.toBeNull();
    for (const tabla of TABLAS_BOT) expect(m![1]).toContain(`public.${tabla}`);
  });

  it('no crea políticas ni concede permisos (la lectura del admin es de la fase 6)', () => {
    expect(sql).not.toMatch(/create policy/);
    expect(sql).not.toMatch(/\bgrant\b/);
    expect(sql).not.toMatch(/supabase_realtime/);
  });

  it('no borra datos ni columnas existentes', () => {
    expect(sql).not.toMatch(/\b(delete from|truncate|drop table|drop column)\b/);
  });
});

describe('migración 20261212_bot_ventas: idempotencia', () => {
  it('toda columna se añade con if not exists', () => {
    const todas = [...sql.matchAll(/add column\s+(?!if not exists)(\w+)/g)].map((m) => m[1]);
    expect(todas).toEqual([]);
  });

  it('todo índice se crea con if not exists', () => {
    expect(sql).not.toMatch(/create (unique )?index (?!if not exists)/);
  });

  it('cada constraint se borra con if exists antes de añadirse', () => {
    const nombres = [...sql.matchAll(/add constraint (\w+)/g)].map((m) => m[1]);
    expect(nombres.length).toBeGreaterThan(0);
    for (const nombre of nombres) {
      const borrado = sql.indexOf(`drop constraint if exists ${nombre}`);
      expect(borrado).toBeGreaterThan(-1);
      expect(borrado).toBeLessThan(sql.indexOf(`add constraint ${nombre}`));
    }
  });

  it.each(Object.entries(COLUMNAS_NUEVAS))('añade a %s exactamente sus columnas', (tabla, columnas) => {
    expect(columnasAnadidas(tabla).sort()).toEqual([...columnas].sort());
  });

  it('los contadores de costo no se rellenan con 0 en las filas viejas (ningún dato inventado)', () => {
    expect(sql).not.toMatch(/add column if not exists \w+ [^,;]*\bdefault\b/);
  });
});

describe('los CHECK coinciden con src/lib/bot/estado.ts', () => {
  it.each([
    ['bot_status', ESTADOS_CONVERSACION],
    ['temperature', TEMPERATURAS],
    ['device', DISPOSITIVOS],
    ['source', FUENTES_LEAD],
  ] as const)('%s', (columna, constantes) => {
    expect(valoresDelCheck(columna).sort()).toEqual([...constantes].sort());
  });

  it('las fuentes de lead conservan las cuatro de antes y suman la del bot', () => {
    expect(FUENTES_LEAD).toEqual(
      expect.arrayContaining(['contact_form', 'budget_calculator', 'chatbot', 'manual', FUENTE_LEAD_BOT]),
    );
    expect(FUENTE_LEAD_BOT).not.toBe('chatbot');
  });
});

describe('los tipos generados están al día', () => {
  it.each(Object.entries(COLUMNAS_NUEVAS))('%s tiene cada columna nueva', (tabla, columnas) => {
    expect(columnasDelRow(tabla)).toEqual(expect.arrayContaining([...columnas]));
  });

  it('leads tiene source', () => {
    expect(columnasDelRow('leads')).toContain('source');
  });
});

describe('intentoBloqueado (lo usa npm run db:permisos)', () => {
  it('cuenta como bloqueado el error de permisos de Postgres', () => {
    expect(intentoBloqueado({ error: { code: '42501' }, filas: 0 })).toBe(true);
  });

  it('no da por bueno un resultado sin filas: con RLS sola sale igual y no prueba el revoke', () => {
    expect(intentoBloqueado({ error: null, filas: 0 })).toBe(false);
  });

  it('no da por bueno que devuelva filas', () => {
    expect(intentoBloqueado({ error: null, filas: 1 })).toBe(false);
  });

  it('no da por bueno otro error: no prueba nada (red, restricción, esquema)', () => {
    expect(intentoBloqueado({ error: { code: '23514' }, filas: 0 })).toBe(false);
    expect(intentoBloqueado({ error: {}, filas: 0 })).toBe(false);
  });
});

describe('migración 20261225_bot_mensajes_adjuntos', () => {
  const archivo = readFileSync(join(raiz, 'supabase', 'migrations', '20261225_bot_mensajes_adjuntos.sql'), 'utf8');
  const adjuntos = sinComentarios(archivo).toLowerCase();

  it('añade messages.attachments como jsonb, idempotente, sin valor por defecto ni restricciones', () => {
    expect(adjuntos).toMatch(/alter table public\.messages\s+add column if not exists attachments jsonb\s*;/);
    expect(adjuntos).not.toMatch(/attachments jsonb\s+(not null|default)/);
  });

  it('no borra nada, no concede permisos, no crea políticas ni índices', () => {
    expect(adjuntos).not.toMatch(/\bdrop\b/);
    expect(adjuntos).not.toMatch(/\bgrant\b/);
    expect(adjuntos).not.toMatch(/\brevoke\b/);
    expect(adjuntos).not.toMatch(/create policy/);
    expect(adjuntos).not.toMatch(/create (unique )?index/);
  });

  it('comenta la columna y recarga el esquema de PostgREST', () => {
    expect(adjuntos).toMatch(/comment on column public\.messages\.attachments is\s+'/);
    expect(adjuntos).toMatch(/notify pgrst, 'reload schema';/);
  });

  it('la cabecera dice que es idempotente y que la aplicación funciona sin ella', () => {
    expect(archivo).toMatch(/idempotente/i);
    expect(archivo).toMatch(/sin tarjetas/i);
  });

  it('los tipos generados tienen messages.attachments (Row obligatoria en Json | null, opcional en Insert y Update)', () => {
    const m = tipos.match(/\n      messages: \{\n([\s\S]*?)\n        Relationships/);
    expect(m?.[1]).toBeDefined();
    const bloques = m![1].split(/\n        (?=Insert: \{|Update: \{)/);
    expect(bloques[0]).toContain('attachments: Json | null');
    expect(bloques[1]).toContain('attachments?: Json | null');
    expect(bloques[2]).toContain('attachments?: Json | null');
  });
});
