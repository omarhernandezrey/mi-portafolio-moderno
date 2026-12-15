/**
 * Utilidades de color puras para el tablero (sin DOM). El canvas no resuelve `var()` ni mezclas:
 * `tema.ts` pide al navegador el color calculado de cada token y aquí se convierte a RGB para poder
 * derivar fondos, transparencias y contrastes sin escribir ningún hex en el código.
 */
export type Color = readonly [number, number, number];

const limitar = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Lee `#rgb`, `#rrggbb`, `rgb()/rgba()` y `color(srgb r g b)` (lo que devuelve `getComputedStyle`). */
export function leerColor(texto: string): Color | null {
  const t = texto.trim().toLowerCase();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(t);
  if (m) {
    const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1];
    return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  }
  m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(t);
  if (m) return [limitar(+m[1], 0, 255), limitar(+m[2], 0, 255), limitar(+m[3], 0, 255)];
  m = /^color\(\s*srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)/.exec(t);
  if (m) return [limitar(+m[1] * 255, 0, 255), limitar(+m[2] * 255, 0, 255), limitar(+m[3] * 255, 0, 255)];
  return null;
}

/** Mezcla `a` hacia `b` con `t` en 0..1 (0 = a, 1 = b). */
export function mezclar(a: Color, b: Color, t: number): Color {
  const k = limitar(t, 0, 1);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export const NEGRO: Color = [0, 0, 0];
export const BLANCO: Color = [255, 255, 255];

/** Cadena `rgba(...)` lista para `fillStyle`. */
export function rgba(c: Color, alfa = 1): string {
  return `rgba(${Math.round(c[0])}, ${Math.round(c[1])}, ${Math.round(c[2])}, ${limitar(alfa, 0, 1).toFixed(3)})`;
}

function canal(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminancia(c: Color): number {
  return 0.2126 * canal(c[0]) + 0.7152 * canal(c[1]) + 0.0722 * canal(c[2]);
}

export function contraste(a: Color, b: Color): number {
  const la = luminancia(a);
  const lb = luminancia(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Aclara `c` hacia blanco hasta alcanzar `minimo`:1 contra `fondo` (o lo más cerca posible). */
export function asegurarContraste(c: Color, fondo: Color, minimo: number): Color {
  let actual = c;
  for (let i = 0; i < 12 && contraste(actual, fondo) < minimo; i++) actual = mezclar(actual, BLANCO, 0.15);
  return actual;
}

/** De dos candidatos, el que más contrasta con `fondo`. */
export function elegirLegible(fondo: Color, a: Color, b: Color): Color {
  return contraste(a, fondo) >= contraste(b, fondo) ? a : b;
}
