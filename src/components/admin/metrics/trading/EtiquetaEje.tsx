import React from 'react';

const ALTO = 18;
const RELLENO = 6;

/**
 * Ancho estimado de un texto a 10 px en negrita con numerales tabulares. SVG
 * no mide el texto antes de pintarlo; la estimación va por clases de carácter
 * (cifra, signo estrecho, letra) y queda siempre un poco por encima.
 */
export function anchoEtiqueta(texto: string): number {
  let ancho = 0;
  for (const c of texto) {
    if (/[0-9]/.test(c)) ancho += 6.4;
    else if (/[ ,.:/·íil]/.test(c)) ancho += 3.2;
    else ancho += 6;
  }
  return Math.ceil(ancho) + RELLENO * 2;
}

export interface EtiquetaEjeProps {
  /** Papel de la etiqueta; sale como `data-etiqueta-eje`. */
  nombre: 'ultimo' | 'cursor-valor' | 'cursor-fecha';
  /**
   * `valores`: sobre el eje de la derecha; `x` es el borde izquierdo del margen
   * del eje e `y` el centro. `fechas`: bajo el trazado; `x` es el centro e `y`
   * el borde superior.
   */
  eje: 'valores' | 'fechas';
  x: number;
  y: number;
  texto: string;
  /** Límites horizontales del lienzo: la etiqueta se corre para no salirse. */
  limites: readonly [number, number];
  /** Relleno de la variante `ultimo`: el color de la serie. */
  color?: string;
}

/**
 * Etiqueta sobre un eje. `ultimo` va rellena con el color de la serie y texto
 * en el tono del fondo (5,3:1 sobre `--chart-1`); las de cursor usan la
 * superficie elevada del panel. El texto nunca lleva el color de la serie.
 */
export function EtiquetaEje({ nombre, eje, x, y, texto, limites, color = 'var(--chart-1)' }: EtiquetaEjeProps) {
  const ancho = anchoEtiqueta(texto);
  const esUltimo = nombre === 'ultimo';

  const izquierda =
    eje === 'valores'
      ? Math.min(x, limites[1] - ancho)
      : Math.min(Math.max(x - ancho / 2, limites[0]), Math.max(limites[0], limites[1] - ancho));
  const anchoCaja = eje === 'valores' ? limites[1] - izquierda : ancho;
  const arriba = eje === 'valores' ? y - ALTO / 2 : y;

  return (
    <g data-etiqueta-eje={nombre}>
      <rect
        x={izquierda}
        y={arriba}
        width={anchoCaja}
        height={ALTO}
        rx={3}
        fill={esUltimo ? color : 'var(--admin-raised)'}
        stroke={esUltimo ? undefined : 'var(--admin-line)'}
        strokeWidth={esUltimo ? undefined : 1}
      />
      <text
        x={eje === 'valores' ? izquierda + RELLENO : izquierda + ancho / 2}
        y={arriba + ALTO / 2 + 3.5}
        textAnchor={eje === 'valores' ? 'start' : 'middle'}
        fontSize={10}
        fontWeight={700}
        className={`tabular-nums ${esUltimo ? 'fill-admin-bg' : 'fill-admin-ink'}`}
      >
        {texto}
      </text>
    </g>
  );
}
