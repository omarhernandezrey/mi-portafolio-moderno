import React from 'react';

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
}

/**
 * Último punto de la serie: núcleo, halo pulsante (solo con movimiento
 * permitido, ver `.tr-halo` en globals.css) y etiqueta con el valor.
 */
export function PuntoVivo({ x, y, etiqueta, ancla = 'end', color = 'var(--chart-1)', idBrillo }: PuntoVivoProps) {
  return (
    <g data-punto-vivo>
      <circle className="tr-halo" cx={x} cy={y} r={9} fill={color} opacity={0.22} />
      <circle
        cx={x}
        cy={y}
        r={4.5}
        fill={color}
        stroke="var(--admin-surface)"
        strokeWidth={2}
        filter={idBrillo ? `url(#${idBrillo})` : undefined}
      />
      {etiqueta && (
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
