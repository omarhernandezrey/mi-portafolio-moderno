'use client';

import React, { useMemo, useState } from 'react';
import { assignSeriesColors } from '@/lib/charts/palette';
import type { LenguajeAgregado } from '@/lib/metrics/github-summary';
import { decimal, entero } from './trading/formato';

export interface LanguagesBarChartProps {
  data: readonly LenguajeAgregado[];
}

/** El ticker solo se desplaza con suficientes lenguajes; con pocos, una lista estática se lee mejor. */
const MINIMO_PARA_TICKER = 4;

function formatearBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${decimal(bytes / 1_000_000)} MB`;
  if (bytes >= 1_000) return `${decimal(bytes / 1_000)} KB`;
  return `${entero(bytes)} B`;
}

/**
 * Lenguajes por bytes (estilo tablero): una barra apilada con el reparto y un
 * ticker con la lista. Los lenguajes son categorías con identidad propia, así
 * que usan `assignSeriesColors` (8 colores fijos en orden; del 9.º en
 * adelante, «Otros» en gris) y el color solo va en la marca: el nombre y el
 * porcentaje se escriben en tinta.
 */
export function LanguagesBarChart({ data }: LanguagesBarChartProps) {
  const [pausado, setPausado] = useState(false);
  const filas = useMemo(
    () =>
      assignSeriesColors(data, (d) => d.lenguaje).map((serie) => ({
        nombre: serie.key,
        color: serie.color,
        bytes: serie.items.reduce((s, it) => s + it.bytes, 0),
        porcentaje: serie.items.reduce((s, it) => s + it.porcentaje, 0),
      })),
    [data],
  );

  if (filas.length === 0) {
    return (
      <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
        Sin datos de lenguajes todavía: el cron de GitHub guarda bytes por lenguaje desde esta tarea, así que aparecerán en la próxima corrida.
      </p>
    );
  }

  const animado = filas.length >= MINIMO_PARA_TICKER;
  const resumen = filas.map((f) => `${f.nombre} ${decimal(f.porcentaje)} %`).join(', ');

  const items = (
    <>
      {filas.map((f) => (
        <li key={f.nombre} className="flex items-center gap-2 whitespace-nowrap text-xs">
          <span data-marca aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: f.color }} />
          <span className="font-medium text-admin-ink">{f.nombre}</span>
          <span className="tabular-nums text-text-muted">{decimal(f.porcentaje)} %</span>
        </li>
      ))}
    </>
  );

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-admin-ink">Lenguajes</h3>
        <p className="mt-1 text-xs font-medium text-text-muted">Bytes agregados de todos los repositorios.</p>
      </div>

      <div
        role="img"
        aria-label={`Reparto de lenguajes por bytes: ${resumen}`}
        className="flex h-3.5 w-full gap-0.5 overflow-hidden rounded-full"
      >
        {filas.map((f) => (
          <span
            key={f.nombre}
            data-segmento={f.nombre}
            title={`${f.nombre}: ${decimal(f.porcentaje)} %`}
            className="h-full min-w-[3px] first:rounded-l-full last:rounded-r-full"
            style={{ flexGrow: Math.max(f.porcentaje, 0.01), flexBasis: 0, backgroundColor: f.color }}
          />
        ))}
      </div>

      <div className="tr-ticker" data-animado={animado ? 'true' : 'false'} data-pausado={pausado ? 'true' : 'false'}>
        <div className="tr-ticker-pista">
          <ul className="tr-ticker-lista">{items}</ul>
          {animado && (
            <ul className="tr-ticker-lista tr-ticker-copia" aria-hidden="true">
              {items}
            </ul>
          )}
        </div>
      </div>

      {animado && (
        <button
          type="button"
          onClick={() => setPausado((p) => !p)}
          className="inline-flex min-h-11 items-center self-start rounded-field border border-admin-line px-3 text-xs font-medium text-text-muted transition-colors hover:border-primary/30 hover:text-admin-ink"
        >
          {pausado ? 'Reanudar desplazamiento' : 'Pausar desplazamiento'}
        </button>
      )}

      <div className="sr-only">
        <table>
          <caption>Lenguajes por bytes agregados</caption>
          <thead>
            <tr>
              <th scope="col">Lenguaje</th>
              <th scope="col">Bytes</th>
              <th scope="col">Porcentaje</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.nombre}>
                <th scope="row">{f.nombre}</th>
                <td>{formatearBytes(f.bytes)}</td>
                <td>{decimal(f.porcentaje)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
