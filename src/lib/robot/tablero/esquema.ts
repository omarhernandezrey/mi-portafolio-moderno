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

function sumarDias(dia: string, n: number): string {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/**
 * Convierte el resumen del panel en el DTO público. La serie se completa día a día (los días sin
 * registro valen 0, que es lo que significan: ningún commit) para que la curva no salte huecos.
 */
export function construirActividad(resumen: ResumenDePortafolio, hoy: string): Actividad {
  const porDia = new Map(resumen.actividadReciente.map((d) => [d.fecha, d.commits]));
  const serie: Actividad['serie'] = [];
  for (let i = DIAS_SERIE - 1; i >= 0; i--) {
    const f = sumarDias(hoy, -i);
    serie.push({ fecha: f, commits: porDia.get(f) ?? 0 });
  }
  return {
    hoy,
    commits30: resumen.commitsUltimos30Dias,
    variacion30: resumen.variacionCommits30Dias,
    rachaActual: resumen.rachaActual,
    rachaMaxima: resumen.rachaMaxima,
    reposActivos: resumen.reposActivos,
    lenguajes: resumen.lenguajesOrdenados.slice(0, MAX_LENGUAJES).map((l) => ({ nombre: l.lenguaje, porcentaje: l.porcentaje })),
    serie,
  };
}
