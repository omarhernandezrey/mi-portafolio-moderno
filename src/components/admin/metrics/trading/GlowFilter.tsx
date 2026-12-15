import React from 'react';

export interface GlowFilterProps {
  id: string;
  /** Desenfoque del brillo en unidades del viewBox. */
  radio?: number;
  /** Región del filtro en coordenadas del usuario: una línea plana tiene caja de alto 0 y se recortaría. */
  ancho: number;
  alto: number;
}

/**
 * Brillo de la serie principal (excepción de luz aprobada para las gráficas
 * del panel, ver DESIGN.md): el trazo se funde con una copia desenfocada de sí
 * mismo. No lleva color propio; hereda el del elemento al que se aplica.
 */
export function GlowFilter({ id, radio = 3, ancho, alto }: GlowFilterProps) {
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={-20} y={-20} width={ancho + 40} height={alto + 40}>
      <feGaussianBlur in="SourceGraphic" stdDeviation={radio} result="brillo" />
      <feMerge>
        <feMergeNode in="brillo" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}
