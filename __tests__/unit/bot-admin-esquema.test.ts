/**
 * Fase 6 de 7 del bot de ventas: la migración de la bandeja del admin.
 * Parte estática: se lee el SQL y se comprueba idempotencia, permisos y que
 * ninguna política abra los datos a `viewer` ni a la clave anónima.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { VARIANTE_BOT } from '@/lib/bot/estado';

const raiz = join(__dirname, '..', '..');
const sinComentarios = (t: string) => t.replace(/--.*$/gm, '');
const sql = sinComentarios(readFileSync(join(raiz, 'supabase', 'migrations', '20261213_bot_admin.sql'), 'utf8')).toLowerCase();
const tipos = readFileSync(join(raiz, 'src', 'types', 'database.types.ts'), 'utf8');

describe('migración 20261213_bot_admin', () => {
  it('va dentro de una transacción', () => {
    expect(sql).toMatch(/^\s*begin;/);
    expect(sql.trimEnd()).toMatch(/commit;$/);
  });

  describe('bot_settings', () => {
    it('se crea con if not exists, una sola fila y apagada por defecto', () => {
      expect(sql).toContain('create table if not exists public.bot_settings');
      expect(sql).toMatch(/id boolean primary key default true check \(id\)/);
      expect(sql).toMatch(/enabled boolean not null default false/);
      expect(sql).toMatch(/updated_by uuid null references auth\.users on delete set null/);
    });

    it('RLS activo y revoke all a public, anon y authenticated', () => {
      expect(sql).toContain('alter table public.bot_settings enable row level security');
      expect(sql).toMatch(/revoke all on table public\.bot_settings\s+from public, anon, authenticated/);
    });

    it('la fila inicial es idempotente y arranca apagada', () => {
      expect(sql).toMatch(/insert into public\.bot_settings[^;]*values \(true, false\)\s+on conflict do nothing/);
    });

    it('no hay ninguna política sobre bot_settings', () => {
      expect(sql).not.toMatch(/on public\.bot_settings\s+for/);
    });
  });

  describe('lectura del admin', () => {
    const politicas = [...sql.matchAll(/create policy (\w+)\s+on public\.(\w+)([\s\S]*?);/g)];

    it('crea exactamente las dos políticas de lectura', () => {
      expect(politicas.map((m) => [m[1], m[2]])).toEqual([
        ['bot_admin_lee_conversaciones', 'conversations'],
        ['bot_admin_lee_mensajes', 'messages'],
      ]);
    });

    it('cada política se borra con if exists antes de crearse', () => {
      for (const [, nombre, tabla] of politicas) {
        const borrado = sql.indexOf(`drop policy if exists ${nombre} on public.${tabla}`);
        expect(borrado).toBeGreaterThan(-1);
        expect(borrado).toBeLessThan(sql.indexOf(`create policy ${nombre}`));
      }
    });

    it('son FOR SELECT solo para authenticated y delegan en private.bot_puede_leer()', () => {
      for (const cuerpo of politicas.map((m) => m[3])) {
        expect(cuerpo).toMatch(/for select\s+to authenticated/);
        expect(cuerpo).toContain('using ((select private.bot_puede_leer()))');
      }
    });

    it('ninguna política llama a get_auth_role (20261116 le quitó EXECUTE a authenticated)', () => {
      for (const m of politicas) expect(m[0]).not.toContain('get_auth_role');
      expect(sql).not.toContain('get_auth_role');
    });

    describe('private.bot_puede_leer()', () => {
      const cuerpo = sql.match(/create or replace function private\.bot_puede_leer\(\)([\s\S]*?)\$\$;/)?.[1] ?? '';

      it('existe en un esquema que la API no expone', () => {
        expect(sql).toContain('create schema if not exists private');
        expect(sql).toMatch(/revoke all on schema private from public, anon;/);
        expect(sql).toMatch(/grant usage on schema private to authenticated;/);
        expect(cuerpo).not.toBe('');
      });

      it('es security definer, stable y con search_path vacío', () => {
        expect(cuerpo).toMatch(/returns boolean/);
        expect(cuerpo).toMatch(/\bstable\b/);
        expect(cuerpo).toMatch(/security definer/);
        expect(cuerpo).toContain("set search_path = ''");
      });

      it('assistant, u owner con aal2; nunca viewer', () => {
        expect(cuerpo).toContain('from public.user_roles r');
        expect(cuerpo).toContain('r.id = (select auth.uid())');
        expect(cuerpo).toContain("r.role = 'assistant'");
        expect(cuerpo).toMatch(/r\.role = 'owner' and coalesce\(\(select auth\.jwt\(\)->>'aal'\), ''\) = 'aal2'/);
        expect(cuerpo).not.toContain('viewer');
      });

      it('solo authenticated la ejecuta', () => {
        expect(sql).toMatch(/revoke all on function private\.bot_puede_leer\(\) from public, anon;/);
        expect(sql).toMatch(/grant execute on function private\.bot_puede_leer\(\) to authenticated;/);
      });
    });

    it('ninguna política menciona viewer ni abre a anon o public', () => {
      for (const m of politicas) {
        expect(m[0]).not.toContain('viewer');
        expect(m[0]).not.toMatch(/\banon\b|\bto public\b/);
      }
      expect(sql).not.toContain('viewer');
    });

    it('sin insert, update ni delete para nadie', () => {
      expect(sql).not.toMatch(/for (insert|update|delete|all)/);
      expect(sql).not.toMatch(/grant\s+(insert|update|delete|all)/);
    });

    it('grants: select a authenticated, la función de permiso y las dos RPC solo para service_role', () => {
      const grants = [...sql.matchAll(/\bgrant\b[^;]*;/g)].map((m) => m[0].replace(/\s+/g, ' '));
      expect(grants).toEqual([
        'grant usage on schema private to authenticated;',
        'grant execute on function private.bot_puede_leer() to authenticated;',
        'grant select on public.conversations, public.messages to authenticated;',
        'grant execute on function public.bot_ultimos_mensajes(uuid[]) to service_role;',
        'grant execute on function public.bot_conteos_mes(timestamptz, timestamptz) to service_role;',
      ]);
    });

    it('no hay grants a anon ni a public', () => {
      expect(sql).not.toMatch(/\bgrant\b[^;]*\bto\b[^;]*\b(anon|public)\b/);
    });
  });

  describe('Realtime', () => {
    it('añade conversations y messages solo si no están ya en la publicación', () => {
      expect(sql).toMatch(/do \$\$/);
      for (const tabla of ['conversations', 'messages']) {
        expect(sql).toMatch(
          new RegExp(
            `if not exists \\(\\s*select 1 from pg_publication_tables[^)]*tablename = '${tabla}'[^)]*\\) then\\s+alter publication supabase_realtime add table public\\.${tabla};`,
          ),
        );
      }
      expect(sql).toContain("pubname = 'supabase_realtime'");
    });
  });

  describe('orden por última actividad', () => {
    it('un trigger idempotente toca updated_at de la conversación al insertar un mensaje', () => {
      expect(sql).toContain('create or replace function public.bot_tocar_conversacion()');
      expect(sql).toMatch(/drop trigger if exists trg_messages_tocar_conversacion on public\.messages;/);
      expect(sql).toMatch(/after insert on public\.messages\s+for each row execute function public\.bot_tocar_conversacion\(\)/);
      expect(sql).toContain("set search_path = ''");
      // El único security definer es el permiso de lectura (lee user_roles).
      expect([...sql.matchAll(/security definer/g)]).toHaveLength(1);
      expect(sql).toMatch(/revoke all on function public\.bot_tocar_conversacion\(\) from public, anon, authenticated/);
    });

    it('last_activity_at: solo la mueve un mensaje nuevo, no marcar leída (updated_at sí cambia con todo UPDATE)', () => {
      expect(sql).toMatch(/add column if not exists last_activity_at timestamptz/);
      // Relleno idempotente desde el último mensaje, sin tocar updated_at de paso.
      expect(sql).toMatch(/disable trigger trg_conversations_updated_at[\s\S]*where c\.last_activity_at is null[\s\S]*enable trigger trg_conversations_updated_at/);
      expect(sql).toMatch(/alter column last_activity_at set default now\(\)/);
      expect(sql).toMatch(/alter column last_activity_at set not null/);
      expect(sql).toMatch(/set last_activity_at = greatest\(last_activity_at, new\.created_at\)/);
      expect(sql).toMatch(/create index if not exists idx_conversations_bot_actividad\s+on public\.conversations \(last_activity_at desc\)/);
    });

    it('database.types.ts tiene last_activity_at, last_user_message_at y no_leida en conversations', () => {
      const m = tipos.match(/\n      conversations: \{\n        Row: \{\n([\s\S]*?)\n        \}/);
      expect(m?.[1]).toContain('last_activity_at: string');
      expect(m?.[1]).toContain('last_user_message_at: string | null');
      expect(m?.[1]).toContain('no_leida: boolean | null');
    });
  });

  describe('no leídas en la base', () => {
    it('last_user_message_at: relleno idempotente sin tocar updated_at, y el trigger solo la mueve con mensajes del cliente', () => {
      expect(sql).toMatch(/add column if not exists last_user_message_at timestamptz/);
      expect(sql).toMatch(
        /disable trigger trg_conversations_updated_at[\s\S]*set last_user_message_at = u\.ultimo[\s\S]*where m\.role = 'user'[\s\S]*is distinct from u\.ultimo[\s\S]*enable trigger trg_conversations_updated_at/,
      );
      expect(sql).toMatch(/when new\.role = 'user' then greatest\(coalesce\(last_user_message_at, new\.created_at\), new\.created_at\)\s+else last_user_message_at/);
    });

    it('no_leida es una columna generada: sin abrir, o el cliente escribió después de abrirla', () => {
      expect(sql).toMatch(
        /add column if not exists no_leida boolean\s+generated always as \(\s*read_at is null\s+or \(last_user_message_at is not null and read_at < last_user_message_at\)\s*\) stored/,
      );
    });

    it('índice para el último mensaje de cada conversación', () => {
      expect(sql).toMatch(/create index if not exists idx_messages_conversacion_fecha\s+on public\.messages \(conversation_id, created_at desc\)/);
    });
  });

  describe('funciones del servidor', () => {
    const funcion = (nombre: string) => sql.match(new RegExp(`create or replace function public\\.${nombre}\\(([\\s\\S]*?)\\$\\$;`))?.[1] ?? '';

    it('bot_ultimos_mensajes: uno por conversación (distinct on), sin limit global, solo service_role', () => {
      const f = funcion('bot_ultimos_mensajes');
      expect(f).toMatch(/select distinct on \(m\.conversation_id\)/);
      expect(f).toMatch(/order by m\.conversation_id, m\.created_at desc/);
      expect(f).not.toMatch(/\blimit\b/);
      expect(f).not.toMatch(/security definer/);
      expect(sql).toMatch(/revoke all on function public\.bot_ultimos_mensajes\(uuid\[\]\) from public, anon, authenticated;/);
    });

    it('bot_conteos_mes: cuenta en la base con las reglas de "con datos" y cotización, solo del bot', () => {
      const f = funcion('bot_conteos_mes');
      expect(f).toContain(`c.variant = '${VARIANTE_BOT}'`);
      expect(f).toContain("c.bot_status = 'with_contact'");
      for (const col of ['visitor_phone', 'visitor_email', 'quoted_service']) {
        expect(f).toContain(`nullif(btrim(c.${col}, e' \\t\\r\\n'), '') is not null`);
      }
      expect(f).toMatch(/c\.created_at >= p_desde\s+and \(p_hasta is null or c\.created_at < p_hasta\)/);
      expect(f).not.toMatch(/security definer/);
      expect(sql).toMatch(/revoke all on function public\.bot_conteos_mes\(timestamptz, timestamptz\) from public, anon, authenticated;/);
    });
  });

  it('borrar una conversación desenlaza su lead en la misma sentencia (on delete set null)', () => {
    expect(sql).toMatch(/alter table public\.leads drop constraint if exists leads_conversation_id_fkey;/);
    expect(sql).toMatch(
      /add constraint leads_conversation_id_fkey\s+foreign key \(conversation_id\) references public\.conversations \(id\) on delete set null;/,
    );
  });

  it('no borra datos', () => {
    expect(sql).not.toMatch(/\b(delete from|truncate|drop table|drop column)\b/);
  });

  it('database.types.ts tiene bot_settings con sus cuatro columnas', () => {
    const m = tipos.match(/\n      bot_settings: \{\n        Row: \{\n([\s\S]*?)\n        \}/);
    expect(m).not.toBeNull();
    const cols = [...m![1].matchAll(/^\s+(\w+):/gm)].map((c) => c[1]);
    expect(cols.sort()).toEqual(['enabled', 'id', 'updated_at', 'updated_by']);
  });
});
