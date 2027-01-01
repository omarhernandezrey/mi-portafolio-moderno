/**
 * DTO público de la actividad de GitHub que enseña la tablet del robot.
 *
 * Solo agregados: nunca nombres de repositorios (`commitsPorRepositorio` del resumen del panel
 * se queda fuera a propósito). El servidor lo construye y el cliente lo vuelve a validar con el
 * MISMO esquema, así que una respuesta manipulada o rota no llega al dibujo.
 */
import { z } from 'zod';
import type { ResumenDePortafolio } from '@/lib/metrics/github-summary';

/** Días de serie diaria que viajan en el DTO. */
export const DIAS_SERIE = 90;
const MAX_LENGUAJES = 5;

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const entero = z.number().int().min(0).max(1_000_000);

export const ActividadSchema = z
  .object({
    /** Día de referencia (Bogotá) de la serie: el último elemento. */
    hoy: fecha,
    /**
     * Día de la última captura del cron de métricas. Opcional: una respuesta anterior a este campo puede seguir en
     * la caché del CDN (hasta un día) y no debe dejar la tablet en «Sin datos»; sin él, el tablero no dice «EN VIVO».
     */
    actualizado: fecha.optional(),
    commits30: entero,
    /** % contra los 30 días anteriores; `null` sin base de comparación. */
    variacion30: z.number().finite().min(-100_000).max(100_000).nullable(),
    rachaActual: entero,
    rachaMaxima: entero,
    reposActivos: entero,
    lenguajes: z
      .array(z.object({ nombre: z.string().min(1).max(40), porcentaje: z.number().finite().min(0).max(100) }).strict())
      .max(MAX_LENGUAJES),
    serie: z.array(z.object({ fecha, commits: entero }).strict()).max(120),
  })
  .strict();

export type Actividad = z.infer<typeof ActividadSchema>;

/** El cron de métricas corre una vez al día: la captura de hoy o la de ayer todavía es el dato vigente. */
export const DIAS_AL_DIA = 1;

function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const DIA_MS = 86_400_000;

/** Días enteros de `desde` a `hasta` (ambos `AAAA-MM-DD`). */
function diasEntre(desde: string, hasta: string): number {
  return Math.round((Date.parse(`${hasta}T00:00:00Z`) - Date.parse(`${desde}T00:00:00Z`)) / DIA_MS);
}

/** Día (`AAAA-MM-DD`) de la captura más reciente de las filas; `undefined` si ninguna trae una fecha válida. */
export function ultimaCaptura(filas: ReadonlyArray<{ captured_at?: string | null }>): string | undefined {
  let ultima: string | undefined;
  for (const f of filas) {
    const dia = f.captured_at?.slice(0, 10);
    if (dia && fecha.safeParse(dia).success && (!ultima || dia > ultima)) ultima = dia;
  }
  return ultima;
}

/**
 * ¿Respalda el dato el rótulo «EN VIVO»? Solo si la última captura es de hoy o de ayer. Una captura «de mañana»
 * también vale: el cron fecha en UTC y de noche en Bogotá va un día por delante.
 */
export function datosAlDia(datos: Pick<Actividad, 'hoy' | 'actualizado'>): boolean {
  return datos.actualizado !== undefined && diasEntre(datos.actualizado, datos.hoy) <= DIAS_AL_DIA;
}

/**
 * Convierte el resumen del panel en el DTO público. La serie se completa día a día (los días sin
 * registro valen 0, que es lo que significan: ningún commit) para que la curva no salte huecos.
 */
export function construirActividad(resumen: ResumenDePortafolio, hoy: string, actualizado?: string): Actividad {
  const porDia = new Map(resumen.actividadReciente.map((d) => [d.fecha, d.commits]));
  const serie: Actividad['serie'] = [];
  for (let i = DIAS_SERIE - 1; i >= 0; i--) {
    const f = sumarDias(hoy, -i);
    serie.push({ fecha: f, commits: porDia.get(f) ?? 0 });
  }
  return {
    hoy,
    ...(actualizado === undefined ? {} : { actualizado }),
    commits30: resumen.commitsUltimos30Dias,
    variacion30: resumen.variacionCommits30Dias,
    rachaActual: resumen.rachaActual,
    rachaMaxima: resumen.rachaMaxima,
    reposActivos: resumen.reposActivos,
    lenguajes: resumen.lenguajesOrdenados.slice(0, MAX_LENGUAJES).map((l) => ({ nombre: l.lenguaje, porcentaje: l.porcentaje })),
    serie,
  };
}
