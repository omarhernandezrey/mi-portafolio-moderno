import type { SerieDiaria } from '@/lib/metrics/github-summary';

/** Datos DE PRUEBA para los tests y el laboratorio de desarrollo: no son métricas reales. */
export function serieDePrueba(dias: number, hasta = '2026-11-16'): SerieDiaria[] {
  const fin = new Date(`${hasta}T00:00:00Z`);
  const patron = [3, 0, 5, 2, 9, 1, 4];
  return Array.from({ length: dias }, (_, i) => {
    const f = new Date(fin);
    f.setUTCDate(f.getUTCDate() - (dias - 1 - i));
    return { fecha: f.toISOString().slice(0, 10), commits: patron[i % 7] };
  });
}
