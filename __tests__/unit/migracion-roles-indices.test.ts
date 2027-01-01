/**
 * Migración 20261231: el trigger de alta deja de asignar `owner` por correo,
 * y las tres políticas y claves foráneas que marcaba el linter de rendimiento
 * quedan resueltas. La migración se aplica a mano en el SQL Editor, así que
 * esta prueba vigila su texto: idempotente, sin correos y sin perder el
 * endurecimiento de la función (SECURITY DEFINER con search_path vacío).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const RUTA = join(
  __dirname,
  '../../supabase/migrations/20261231_rol_sin_correo_e_indices.sql'
);

function sql(): string {
  return readFileSync(RUTA, 'utf8');
}

/** El SQL sin comentarios de línea, para no contar lo que solo se explica. */
function codigo(): string {
  return sql()
    .split('\n')
    .filter((linea) => !linea.trim().startsWith('--'))
    .join('\n')
    .toLowerCase();
}

describe('migración 20261231_rol_sin_correo_e_indices', () => {
  it('no contiene ninguna dirección de correo', () => {
    expect(sql()).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/);
  });

  /** Solo la definición de la función, desde su CREATE hasta el cierre `$$;`. */
  function funcion(): string {
    const c = codigo();
    const inicio = c.indexOf('create or replace function public.handle_new_user_role()');
    expect(inicio).toBeGreaterThanOrEqual(0);
    const fin = c.indexOf('$$;', inicio);
    expect(fin).toBeGreaterThan(inicio);
    return c.slice(inicio, fin);
  }

  it('redefine handle_new_user_role con viewer fijo y sin CASE por correo', () => {
    const f = funcion();
    expect(f).toContain("'viewer'::public.user_role");
    expect(f).not.toContain('owner');
    expect(f).not.toContain('case');
    expect(f).not.toMatch(/new\.email\s*=/);
    expect(f).toContain('on conflict (id) do nothing');
  });

  it('conserva security definer y search_path vacío', () => {
    const f = funcion();
    expect(f).toContain('security definer');
    expect(f).toMatch(/set search_path = ''/);
  });

  it('crea los tres índices de claves foráneas de forma idempotente', () => {
    const c = codigo();
    for (const [tabla, columna] of [
      ['admin_audit_logs', 'actor_id'],
      ['bot_settings', 'updated_by'],
      ['content_versions', 'actor_id'],
    ]) {
      expect(c).toMatch(
        new RegExp(`create index if not exists \\w+ on public\\.${tabla} \\(${columna}\\)`)
      );
    }
  });

  it('las tres políticas evalúan auth.uid() una sola vez por consulta', () => {
    const c = codigo();
    for (const politica of [
      'users can view own role',
      'owners can read audit logs',
      'owners pueden leer el historial de contenido',
    ]) {
      expect(c).toContain(`alter policy "${politica}"`);
    }
    // Ninguna llamada suelta: toda aparición va envuelta en (select …).
    const sueltas = c.match(/(?<!select )auth\.uid\(\)/g) ?? [];
    expect(sueltas).toHaveLength(0);
    expect((c.match(/\(select auth\.uid\(\)\)/g) ?? []).length).toBe(3);
  });

  it('va en una transacción', () => {
    const c = codigo();
    expect(c.trim().startsWith('begin;')).toBe(true);
    expect(c.trim().endsWith('commit;')).toBe(true);
  });
});
