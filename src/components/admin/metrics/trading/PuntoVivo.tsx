import React from 'react';
import { EtiquetaEje } from './EtiquetaEje';

export interface PuntoVivoProps {
  x: number;
  y: number;
  /** Etiqueta del valor, p. ej. «3,4 /día». Va en tinta, no en el color de la serie. */
  etiqueta?: string;
  /** Lado hacia el que se escribe la etiqueta; `end` la deja a la izquierda del punto. */
  ancla?: 'start' | 'end';
  color?: string;
  /** Id de un `GlowFilter` ya definido en el mismo SVG. */
  idBrillo?: string;
  /**
   * Con eje de valores a la derecha: la etiqueta deja de flotar junto al punto
   * y pasa a ser una marca rellena sobre el eje, unida al punto por una línea
   * punteada. `x` es el borde izquierdo del margen del eje; `fin`, el borde
   * derecho del lienzo.
   */
  eje?: { x: number; fin: number };
}

/**
 * Último punto de la serie: núcleo, halo pulsante (solo con movimiento
 * permitido, ver `.tr-halo` en globals.css) y etiqueta con el valor.
 */
export function PuntoVivo({ x, y, etiqueta, ancla = 'end', color = 'var(--chart-1)', idBrillo, eje }: PuntoVivoProps) {
  return (
    <g data-punto-vivo>
      {eje && (
        <line data-linea-ultimo x1={x} x2={eje.x} y1={y} y2={y} stroke={color} strokeWidth={1} strokeDasharray="2 3" opacity={0.75} />
      )}
      <circle className="tr-halo" cx={x} cy={y} r={14} fill={color} opacity={0.3} />
      {etiqueta && eje && (
        <EtiquetaEje nombre="ultimo" eje="valores" x={eje.x} y={y} texto={etiqueta} limites={[0, eje.fin]} color={color} />
      )}
      <circle
        cx={x}
        cy={y}
        r={4.5}
        fill={color}
        stroke="var(--admin-surface)"
        strokeWidth={2}
        filter={idBrillo ? `url(#${idBrillo})` : undefined}
      />
      {etiqueta && !eje && (
        <text
          x={ancla === 'end' ? x - 10 : x + 10}
          y={y - 11}
          textAnchor={ancla}
          fontSize={11}
          fontWeight={700}
          className="fill-admin-ink tabular-nums"
          stroke="var(--admin-surface)"
          strokeWidth={3}
          paintOrder="stroke"
        >
          {etiqueta}
        </text>
      )}
    </g>
  );
}
