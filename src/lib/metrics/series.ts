/**
 * Funciones puras sobre la serie diaria REAL de commits, compartidas por el
 * tablero de la tablet del robot y las gráficas del panel `/admin`.
 * Ninguna inventa datos: las velas y la media móvil solo reagrupan lo recibido.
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

/**
 * Velas semanales: cada una resume 7 días consecutivos (la última termina hoy):
 * apertura = commits del primer día, cierre = commits del último, máximo y
 * mínimo = el día más y menos activo de esa semana. Se rotulan «commits por
 * semana»: no hay ningún precio ni dato inventado.
 * Hasta `semanas` velas completas; los días sobrantes del principio se descartan.
 */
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

/** Suma de commits de los últimos `dias` elementos de la serie. */
export function sumarCommits(serie: readonly DiaSerie[], dias: number): number {
  const n = Math.max(0, Math.floor(dias));
  if (n === 0) return 0;
  return serie.slice(-n).reduce((s, d) => s + d.commits, 0);
}

export type DireccionVariacion = 'sube' | 'baja' | 'igual' | 'sinBase';

/** Semántica del chip: sube (▲, éxito), baja (▼, peligro), igual o sin base de comparación (neutro). */
export function direccionDeVariacion(v: number | null): DireccionVariacion {
  if (v === null || !Number.isFinite(v)) return 'sinBase';
  const r = Math.round(v * 10) / 10;
  if (r > 0) return 'sube';
  if (r < 0) return 'baja';
  return 'igual';
}

/** Texto con signo explícito (no solo color) y un decimal solo si hace falta. */
export function formatearVariacion(v: number, locale: string): string {
  const redondeado = Math.round(v * 10) / 10;
  const abs = Math.abs(redondeado);
  const n = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: abs % 1 === 0 ? 0 : 1 }).format(abs);
  const signo = redondeado > 0 ? '+' : redondeado < 0 ? '−' : '';
  return `${signo}${n} %`;
}
