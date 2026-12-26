import { FUENTE_LEAD_BOT } from '@/lib/bot/estado';
import { canAccessAdminPath } from '@/lib/admin/permissions';
import type { AdminRole } from '@/lib/admin/roles';

/**
 * Ve los leads del robot quien puede entrar a `/admin/bot`: una sola regla,
 * la de la matriz de permisos. Así, si la matriz cambia, esta puerta cambia
 * con ella y no hay dos criterios que puedan separarse.
 */
export function veLeadsDelRobot(role: AdminRole): boolean {
  return canAccessAdminPath('/admin/bot', role);
}

/**
 * Filtro de PostgREST para `.or()`. `source` es anulable: `neq` solo descartaría
 * también las filas viejas sin fuente, por eso se conservan con `is.null`.
 */
export const FILTRO_SIN_LEADS_DEL_ROBOT = `source.is.null,source.neq.${FUENTE_LEAD_BOT}`;

/** `null` = el rol ve todo y no hay que filtrar. */
export function filtroLeadsVisibles(role: AdminRole): string | null {
  return veLeadsDelRobot(role) ? null : FILTRO_SIN_LEADS_DEL_ROBOT;
}

/** El mismo predicado para una fila ya leída. */
export function leadVisibleParaRol(lead: { source?: string | null }, role: AdminRole): boolean {
  return veLeadsDelRobot(role) || lead.source !== FUENTE_LEAD_BOT;
}

/** Para lecturas con el lead embebido (tickets): `null` si el rol no puede verlo. */
export function leadEmbebidoParaRol<L extends { source?: string | null }>(
  lead: L | null | undefined,
  role: AdminRole
): L | null {
  if (!lead) return null;
  return leadVisibleParaRol(lead, role) ? lead : null;
}
