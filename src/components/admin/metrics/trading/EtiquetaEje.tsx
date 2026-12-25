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

/** Aire que se deja a cada lado de la etiqueta del cursor antes de la marca vecina. */
const RESPIRO = 4;

/**
 * Tramo horizontal `[izquierda, derecha]` que ocupa una etiqueta del eje de
 * fechas centrada en `x`, ya corrida para no salirse del lienzo.
 */
export function cajaDeFecha(x: number, texto: string, limites: readonly [number, number]): readonly [number, number] {
  const ancho = anchoEtiqueta(texto);
  const izquierda = Math.min(Math.max(x - ancho / 2, limites[0]), Math.max(limites[0], limites[1] - ancho));
  return [izquierda, izquierda + ancho];
}

/**
 * ¿La marca de fecha centrada en `x` queda pisada por la etiqueta del cursor?
 * Una marca a medias («1 dic» leído como «dic») es peor que ninguna: se oculta.
 */
export function tapaMarca(x: number, texto: string, caja: readonly [number, number]): boolean {
  const medio = (anchoEtiqueta(texto) - RELLENO * 2) / 2;
  return x + medio > caja[0] - RESPIRO && x - medio < caja[1] + RESPIRO;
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

  const izquierda = eje === 'valores' ? Math.min(x, limites[1] - ancho) : cajaDeFecha(x, texto, limites)[0];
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
