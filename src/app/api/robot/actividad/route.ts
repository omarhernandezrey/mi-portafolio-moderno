import { NextResponse } from 'next/server';
import { hoyEnBogota } from '@/lib/github';
import { calcularResumenDePortafolio } from '@/lib/metrics/github-summary';
import { obtenerUltimasMetricasPorRepo } from '@/lib/metrics/github-metrics-query';
import { crearClientePublico } from '@/lib/supabase/public';
import { ActividadSchema, construirActividad } from '@/lib/robot/tablero/esquema';

/** El cron de métricas corre una vez al día: una hora de caché sobra y protege a Supabase. */
export const revalidate = 3600;

const CACHE_OK = 'public, s-maxage=3600, stale-while-revalidate=86400';

/**
 * Actividad de GitHub agregada para la tablet del robot. Pública (la política RLS de
 * `github_metrics` ya permite leerla con la clave anon) y sin nombres de repositorios.
 */
export async function GET() {
  try {
    const filas = await obtenerUltimasMetricasPorRepo(crearClientePublico());
    if (!filas || filas.length === 0) throw new Error('sin métricas');
    const hoy = hoyEnBogota();
    const actividad = ActividadSchema.parse(construirActividad(calcularResumenDePortafolio(filas, hoy), hoy));
    return NextResponse.json(actividad, { headers: { 'Cache-Control': CACHE_OK } });
  } catch (err) {
    // Nada de detalles internos al público.
    console.error('[api/robot/actividad]', err instanceof Error ? err.message : 'error');
    return NextResponse.json({ error: 'No disponible' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
