import { NextResponse } from 'next/server';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { necesitaDesafioMfa, type NivelAal } from '@/lib/admin/mfa';
import { serverEnv } from '@/config/env';
import { type AdminRole, hasMinRole } from './roles';
import { minRoleForApiRequest } from './permissions';
import { isEmailAllowed, maskSecret, sanitizeWebhook } from './access';
import { resolverRolDeUsuario } from './roleCache';
import type { AuditActor } from './audit';

export type AdminAuthSuccess = {
  ok: true;
  user: User;
  role: AdminRole;
  email: string;
  actor: AuditActor;
};

export type AdminAuthFailure = {
  ok: false;
  response: NextResponse;
};

export type AdminAuthResult = AdminAuthSuccess | AdminAuthFailure;

export { isEmailAllowed, maskSecret, sanitizeWebhook };

/**
 * Valida sesión Supabase + rol en user_roles + allowlist opcional.
 * Usar al inicio de cada handler de /api/admin/* y /api/tickets/*.
 */
export async function requireAdmin(minRole: AdminRole = 'viewer'): Promise<AdminAuthResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'No autenticado' }, { status: 401 }),
    };
  }

  const email = user.email || '';

  if (!isEmailAllowed(email, serverEnv.ADMIN_ALLOWED_EMAILS)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Acceso no autorizado' }, { status: 403 }),
    };
  }

  const role = await resolverRolDeUsuario(user.id, () =>
    supabase.from('user_roles').select('role').eq('id', user.id).maybeSingle()
  );

  if (!role) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Sin rol de administración' }, { status: 403 }),
    };
  }

  if (!hasMinRole(role, minRole)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Permisos insuficientes' }, { status: 403 }),
    };
  }

  // Segunda barrera: el middleware solo cubre /admin, /api/admin y /api/tickets;
  // rutas fuera de su matcher que usan requireAdmin quedarían sin MFA. Falla en
  // cerrado: si no se puede leer el nivel, se deniega.
  if (role === 'owner') {
    let exigeDesafio = true;
    try {
      const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
      exigeDesafio = Boolean(error) || !data || necesitaDesafioMfa(data);
    } catch {
      exigeDesafio = true;
    }
    if (exigeDesafio) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: 'Completa la verificación en dos pasos' },
          { status: 403 }
        ),
      };
    }
  }

  return {
    ok: true,
    user,
    role,
    email,
    actor: { userId: user.id, email, role },
  };
}

/** Resuelve rol mínimo según path + método HTTP y valida. */
export async function requireAdminForPath(
  pathname: string,
  method: string = 'GET'
): Promise<AdminAuthResult> {
  return requireAdmin(minRoleForApiRequest(pathname, method));
}

/**
 * Lee el rol del usuario actual sin redirigir ni devolver una respuesta HTTP.
 * Pensado para páginas/componentes servidor que ya están detrás de
 * AdminLayout (que valida sesión + rol) y solo necesitan el rol para decidir
 * qué UI mostrar (ej. ocultar botones de escritura a un `viewer`).
 * Devuelve null si no hay sesión o rol válido (no debería pasar bajo el layout).
 */
export async function getAdminRole(): Promise<AdminRole | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  return resolverRolDeUsuario(user.id, () =>
    supabase.from('user_roles').select('role').eq('id', user.id).maybeSingle()
  );
}

/**
 * Nivel de garantía (aal1/aal2) de la sesión actual. `null` si no se pudo
 * leer: quien lo use debe tratarlo como el nivel más bajo.
 */
export async function nivelAalActual(): Promise<NivelAal> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) return null;
    return data.currentLevel === 'aal2' ? 'aal2' : data.currentLevel === 'aal1' ? 'aal1' : null;
  } catch {
    return null;
  }
}
