import { NextResponse } from 'next/server';
import { hoyEnBogota } from '@/lib/github';
import { calcularResumenDePortafolio } from '@/lib/metrics/github-summary';
import { obtenerUltimasMetricasPorRepo } from '@/lib/metrics/github-metrics-query';
import { crearClientePublico } from '@/lib/supabase/public';
import { ActividadSchema, construirActividad, ultimaCaptura } from '@/lib/robot/tablero/esquema';

/**
 * Dinámica a propósito: con `revalidate` la ruta se prerenderiza en el build y un 503
 * de ese momento quedaría guardado. La caché (1 h) la pone el CDN con `s-maxage`, y solo
 * en las respuestas correctas; el cron de métricas corre una vez al día.
 */
export const dynamic = 'force-dynamic';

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
    const actividad = ActividadSchema.parse(construirActividad(calcularResumenDePortafolio(filas, hoy), hoy, ultimaCaptura(filas)));
    return NextResponse.json(actividad, { headers: { 'Cache-Control': CACHE_OK } });
  } catch (err) {
    // Nada de detalles internos al público.
    console.error('[api/robot/actividad]', err instanceof Error ? err.message : 'error');
    return NextResponse.json({ error: 'No disponible' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
}
