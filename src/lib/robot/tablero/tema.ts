/**
 * Tema del tablero: colores y fuente resueltos en tiempo de ejecución desde los tokens
 * (`--card-bg-color`, `--primary-color`, `--chart-N`, `--admin-success`…). Ningún color literal.
 * Los tokens del sitio se leen dentro del ámbito `.tablet-pantalla` (globals.css), que los fija:
 * el tablero y el chat comparten un mismo tema y ninguno cambia con la paleta activa.
 */
import { BLANCO, NEGRO, asegurarContraste, elegirLegible, leerColor, mezclar, type Color } from './color';

export interface Tema {
  /** Fondo profundo del tablero. */
  fondo: Color;
  /** Superficie de tarjetas y paneles, un paso por encima del fondo. */
  superficie: Color;
  /** Líneas de rejilla y bordes: tinte del texto con poca opacidad. */
  linea: Color;
  texto: Color;
  /** Texto secundario (≥4.5:1 sobre el fondo). */
  apagado: Color;
  primario: Color;
  acento: Color;
  /** Estados: reservados a la variación ▲/▼, nunca como serie. */
  exito: Color;
  peligro: Color;
  /** Los 8 tonos de datos de la paleta, en orden fijo. */
  serie: readonly Color[];
  fuente: string;
}

export interface EntradasTema {
  cardBg: Color;
  texto: Color;
  blanco: Color;
  muted: Color;
  primario: Color;
  acento: Color;
  exito: Color;
  peligro: Color;
  serie: readonly Color[];
  fuente: string;
}

/**
 * Deriva el tema. El tablero es una pantalla: siempre oscuro y profundo, también si las entradas
 * fueran claras (entonces parte del color de texto, que es oscuro). Los tonos se aclaran lo justo
 * para contrastar con el fondo (3:1 en datos, 4.5:1 en texto).
 */
export function construirTema(e: EntradasTema): Tema {
  const oscura = (c: Color) => c[0] * 0.299 + c[1] * 0.587 + c[2] * 0.114 < 110;
  const base = oscura(e.cardBg) ? e.cardBg : e.texto;
  const fondo = mezclar(base, NEGRO, oscura(e.cardBg) ? 0.62 : 0.35);
  const superficie = mezclar(fondo, BLANCO, 0.06);
  const texto = elegirLegible(fondo, e.blanco, e.texto);
  const apagado = asegurarContraste(mezclar(texto, fondo, 0.38), fondo, 4.5);
  return {
    fondo,
    superficie,
    linea: mezclar(fondo, texto, 0.14),
    texto,
    apagado,
    primario: asegurarContraste(e.primario, fondo, 3),
    acento: asegurarContraste(e.acento, fondo, 3),
    exito: asegurarContraste(e.exito, fondo, 4.5),
    peligro: asegurarContraste(e.peligro, fondo, 4.5),
    serie: e.serie.map((c) => asegurarContraste(c, fondo, 3)),
    fuente: e.fuente,
  };
}

/** Color calculado de un valor CSS (`var(--x)`, `#abc`, `color-mix(...)`) usando un nodo de prueba. */
function resolver(nodo: HTMLElement, valor: string): Color | null {
  nodo.style.color = '';
  nodo.style.color = valor;
  return leerColor(getComputedStyle(nodo).color);
}

const SERIE_VARS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)', 'var(--chart-6)', 'var(--chart-7)', 'var(--chart-8)'];

/** Lee el tema del documento. Solo en el navegador. */
export function leerTemaDelDocumento(): Tema {
  const raiz = document.documentElement;
  // La sonda lleva el ámbito de la pantalla: lee los valores fijos, no los de la paleta activa.
  const sonda = document.createElement('div');
  sonda.className = 'tablet-pantalla';
  sonda.setAttribute('aria-hidden', 'true');
  sonda.style.display = 'none';
  raiz.appendChild(sonda);
  // Los tokens de estado viven en `.admin-shell`: la sonda interior los hereda de ahí.
  const sondaEstado = document.createElement('div');
  sondaEstado.className = 'admin-shell';
  sondaEstado.style.display = 'none';
  raiz.appendChild(sondaEstado);
  const sondaFuente = document.createElement('div');
  sondaFuente.style.display = 'none';
  document.body.appendChild(sondaFuente);
  try {
    const gris: Color = [128, 128, 128];
    const v = (nombre: string, respaldo: Color = gris) => resolver(sonda, `var(${nombre})`) ?? respaldo;
    const estado = (nombre: string) => resolver(sondaEstado, `var(${nombre})`) ?? gris;
    // `--font-body` (next/font) se define en <body>, no en <html>: la sonda va dentro de <body> y
    // repite la pila del sitio (`--main-font-family` de globals.css, que desde :root no resuelve).
    sondaFuente.style.fontFamily = 'var(--font-body), "Segoe UI", arial, sans-serif';
    const familia = getComputedStyle(sondaFuente).fontFamily || 'sans-serif';
    return construirTema({
      cardBg: v('--card-bg-color'),
      texto: v('--text-color'),
      blanco: v('--white-color'),
      muted: v('--muted-color'),
      primario: v('--primary-color'),
      acento: v('--accent-color'),
      exito: estado('--admin-success'),
      peligro: estado('--admin-danger'),
      serie: SERIE_VARS.map((s) => resolver(sonda, s) ?? gris),
      fuente: familia,
    });
  } finally {
    sonda.remove();
    sondaEstado.remove();
    sondaFuente.remove();
  }
}
