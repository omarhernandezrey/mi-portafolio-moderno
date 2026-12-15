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
  const margen = Math.max(20, radio * 4);
  return (
    <filter id={id} filterUnits="userSpaceOnUse" x={-margen} y={-margen} width={ancho + margen * 2} height={alto + margen * 2}>
      <feGaussianBlur in="SourceGraphic" stdDeviation={radio} result="brillo" />
      {/* El desenfoque se funde dos veces: así el brillo es tan intenso como el de la tablet. */}
      <feMerge>
        <feMergeNode in="brillo" />
        <feMergeNode in="brillo" />
        <feMergeNode in="SourceGraphic" />
      </feMerge>
    </filter>
  );
}
