/**
 * Velas semanales derivadas de la serie diaria REAL de commits.
 * Cada vela resume 7 días consecutivos (la última termina hoy): apertura = commits del primer día,
 * cierre = commits del último, máximo y mínimo = el día más y menos activo de esa semana.
 * La gráfica las rotula «commits por semana»: no hay ningún precio ni dato inventado.
 */
export interface DiaSerie {
  fecha: string;
  commits: number;
}

export interface Vela {
  /** Primer día de la semana (YYYY-MM-DD). */
  desde: string;
  apertura: number;
  cierre: number;
  maximo: number;
  minimo: number;
  /** Total de commits de la semana (para el pie y la accesibilidad). */
  total: number;
}

const DIAS_POR_VELA = 7;

/** Hasta `semanas` velas completas; los días sobrantes del principio se descartan. */
export function velasSemanales(serie: readonly DiaSerie[], semanas = 12): Vela[] {
  const completas = Math.min(Math.floor(serie.length / DIAS_POR_VELA), Math.max(0, Math.floor(semanas)));
  const inicio = serie.length - completas * DIAS_POR_VELA;
  const velas: Vela[] = [];
  for (let i = 0; i < completas; i++) {
    const dias = serie.slice(inicio + i * DIAS_POR_VELA, inicio + (i + 1) * DIAS_POR_VELA);
    const valores = dias.map((d) => d.commits);
    velas.push({
      desde: dias[0].fecha,
      apertura: valores[0],
      cierre: valores[valores.length - 1],
      maximo: Math.max(...valores),
      minimo: Math.min(...valores),
      total: valores.reduce((a, b) => a + b, 0),
    });
  }
  return velas;
}

/** Media móvil simple; los primeros puntos usan la ventana disponible (sin inventar valores previos). */
export function mediaMovil(valores: readonly number[], ventana = 7): number[] {
  const out: number[] = [];
  let suma = 0;
  for (let i = 0; i < valores.length; i++) {
    suma += valores[i];
    if (i >= ventana) suma -= valores[i - ventana];
    out.push(suma / Math.min(i + 1, ventana));
  }
  return out;
}
