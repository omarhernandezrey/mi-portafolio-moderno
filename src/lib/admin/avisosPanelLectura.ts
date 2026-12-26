/**
 * Lectura de los avisos del panel `/admin`.
 *
 * Solo para el servidor: lee con la clave de servicio, que se salta la RLS. Por
 * eso el corte por rol se hace AQUÍ y no en el cliente: a un rol que no ve el
 * robot ni se le consulta `conversations`, ni sus leads existen en los conteos.
 * La regla de quién ve el robot es `veLeadsDelRobot`; no se reimplementa.
 *
 * Los errores de las consultas de leads se relanzan solo con el código
 * (`avisos-db <operación>: <código>`), nunca con el mensaje, que describe el esquema.
 */
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  MAX_AVISOS_PANEL,
  componerAvisosPanel,
  type AvisosPanel,
  type LeadNuevo,
} from '@/lib/admin/avisosPanel';
import { FILTRO_SIN_LEADS_DEL_ROBOT, filtroLeadsVisibles, veLeadsDelRobot } from '@/lib/admin/leadsVisibles';
import type { AdminRole } from '@/lib/admin/roles';
import type { LeadStatus } from '@/lib/admin/types';
import { contarNoLeidas, listarNoLeidasRecientes } from '@/lib/bot/admin';

const ESTADO_NUEVO: LeadStatus = 'new';

function lanzar(operacion: string, error: { code?: string } | null): void {
  if (error) throw new Error(`avisos-db ${operacion}: ${error.code ?? 'error'}`);
}

const texto = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Mismo patrón que `leads/page.tsx`: `.or(filtro)` del rol más `.eq('status', ...)`. `null` = sin filtro. */
async function contarLeadsNuevos(db: SupabaseClient, filtro: string | null, operacion: string): Promise<number> {
  let consulta = db.from('leads').select('id', { count: 'exact', head: true });
  if (filtro) consulta = consulta.or(filtro);
  const { count, error } = await consulta.eq('status', ESTADO_NUEVO);
  lanzar(operacion, error);
  return count ?? 0;
}

async function listarLeadsNuevosRecientes(db: SupabaseClient): Promise<LeadNuevo[]> {
  // `nullsFirst: false`: en Postgres un `ORDER BY ... DESC` pone los nulos primero, así que con el
  // tope una fila sin fecha ocuparía un hueco y dejaría fuera a un lead reciente antes de que la
  // composición pura pueda reordenar. (En conversaciones no hace falta: `last_activity_at` es NOT NULL.)
  const { data, error } = await db
    .from('leads')
    .select('id, name, source, created_at')
    .eq('status', ESTADO_NUEVO)
    .or(FILTRO_SIN_LEADS_DEL_ROBOT)
    .order('created_at', { ascending: false, nullsFirst: false })
    .limit(MAX_AVISOS_PANEL);
  lanzar('listarLeadsNuevos', error);
  return ((data as Record<string, unknown>[] | null) ?? []).flatMap((f): LeadNuevo[] => {
    const id = texto(f.id);
    return id === null ? [] : [{ id, name: texto(f.name), source: texto(f.source), createdAt: texto(f.created_at) }];
  });
}

export async function leerAvisosPanel(db: SupabaseClient, role: AdminRole): Promise<AvisosPanel> {
  const veBot = veLeadsDelRobot(role);
  const filtroVisibles = filtroLeadsVisibles(role);

  const [sinLeer, recientesBot, nuevosOtrasFuentes, visiblesAparte, recientesLeads] = await Promise.all([
    veBot ? contarNoLeidas(db) : Promise.resolve(null),
    veBot ? listarNoLeidasRecientes(db, MAX_AVISOS_PANEL) : Promise.resolve(null),
    contarLeadsNuevos(db, FILTRO_SIN_LEADS_DEL_ROBOT, 'contarLeadsNuevos'),
    // Si el filtro del rol es el mismo (viewer), el número ya lo da la consulta anterior.
    filtroVisibles === FILTRO_SIN_LEADS_DEL_ROBOT
      ? Promise.resolve(null)
      : contarLeadsNuevos(db, filtroVisibles, 'contarLeadsNuevosVisibles'),
    listarLeadsNuevosRecientes(db),
  ]);

  return componerAvisosPanel({
    bot: sinLeer === null || recientesBot === null ? null : { sinLeer, recientes: recientesBot },
    leads: {
      nuevosOtrasFuentes,
      nuevosVisibles: visiblesAparte ?? nuevosOtrasFuentes,
      recientes: recientesLeads,
    },
  });
}
