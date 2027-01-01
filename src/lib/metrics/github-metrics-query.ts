import type { SupabaseClient } from '@supabase/supabase-js';
import type { FilaMetricasRepo } from '@/lib/metrics/github-summary';

/**
 * Última fila capturada por repo (T-14). `github_metrics` guarda una fila
 * por (repo, día): se piden todas ordenadas por fecha descendente y se
 * queda la primera que aparece de cada repo, sin pedirle a Postgres un
 * `DISTINCT ON` desde el cliente de Supabase.
 *
 * Recibe el cliente: el panel pasa el de servidor y la ruta pública del
 * robot pasa el `anon` (la política RLS de lectura pública basta).
 */
export async function obtenerUltimasMetricasPorRepo(
  cliente: Pick<SupabaseClient, 'from'>,
): Promise<FilaMetricasRepo[] | null> {
  // T-31: sin límite, esta consulta crece una fila por repo y por día para
  // siempre — hoy ~100 repos, dentro de un año serían ~36.500 filas solo
  // para quedarse con la más reciente de cada uno. El cron escribe todos
  // los repos casi en el mismo instante, así que con 300 filas (~3x el
  // conteo actual de repos) sobra margen para encontrar la última de cada
  // repo sin traer el historial completo.
  const { data, error } = await cliente
    .from('github_metrics')
    .select('repo, daily_activity, languages_bytes, captured_at')
    .order('captured_at', { ascending: false })
    .limit(300);

  if (error) {
    console.error(`[metrics/github-metrics-query] github_metrics: ${error.message}`);
    return null;
  }

  const vistos = new Set<string>();
  const filas: FilaMetricasRepo[] = [];
  for (const fila of data ?? []) {
    if (vistos.has(fila.repo)) continue;
    vistos.add(fila.repo);
    filas.push({
      repo: fila.repo,
      daily_activity: fila.daily_activity ?? [],
      languages_bytes: fila.languages_bytes ?? {},
      captured_at: fila.captured_at ?? null,
    });
  }
  return filas;
}
