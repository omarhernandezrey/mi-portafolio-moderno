/**
 * Escala del eje de valores: de 0 a un tope «redondo» con 3 o 4 marcas
 * equidistantes, para que el eje diga 0 · 2 · 4 y no 0 · 1,87 · 3,74.
 * No toca los datos: solo decide dónde caen las marcas.
 */
export interface EscalaBonita {
  /** Tope del eje (última marca); nunca queda por debajo del máximo real. */
  max: number;
  /** Marcas de 0 a `max`, equidistantes. */
  ticks: number[];
  /** Decimales que necesita la marca más fina para leerse sin redondear. */
  decimales: number;
}

export interface OpcionesEscala {
  /** Unidades indivisibles (commits, leads): el paso mínimo es 1. */
  entera?: boolean;
}

const INTERVALOS = 3;

export function escalaBonita(maximo: number, { entera = false }: OpcionesEscala = {}): EscalaBonita {
  const tope = Number.isFinite(maximo) && maximo > 0 ? maximo : 1;
  const crudo = tope / INTERVALOS;
  const magnitud = 10 ** Math.floor(Math.log10(crudo));
  const normal = crudo / magnitud;
  let paso = (normal <= 1 ? 1 : normal <= 2 ? 2 : normal <= 5 ? 5 : 10) * magnitud;
  if (entera) paso = Math.max(1, paso);

  // El épsilon absorbe el ruido de coma flotante (0,3 / 0,1 = 2,9999…).
  const cuantas = Math.max(1, Math.ceil(tope / paso - 1e-9));
  const ticks = Array.from({ length: cuantas + 1 }, (_, i) => Number((i * paso).toFixed(6)));

  return {
    max: ticks[ticks.length - 1],
    ticks,
    decimales: paso >= 1 ? 0 : Math.ceil(-Math.log10(paso) - 1e-9),
  };
}

/**
 * Posiciones de las marcas del eje de fechas, contadas desde el último punto
 * hacia atrás con un paso de calendario (día, 2 días, semana, quincena, mes)
 * que deje al menos `separacion` px entre etiquetas.
 */
export function marcasDeFecha(n: number, pasoPx: number, separacion = 64): number[] {
  if (n <= 1) return n === 1 ? [0] : [];
  const minimo = pasoPx > 0 ? Math.ceil(separacion / pasoPx) : n;
  const cada = [1, 2, 7, 14, 30].find((c) => c >= minimo) ?? Math.max(30, minimo);
  const out: number[] = [];
  for (let i = n - 1; i >= 0; i -= cada) out.unshift(i);
  return out;
}
