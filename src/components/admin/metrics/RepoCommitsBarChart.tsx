'use client';

import React, { useMemo } from 'react';
import { assignSeriesColors } from '@/lib/charts/palette';
import type { RepoConCommits } from '@/lib/metrics/github-summary';
import { entero } from './trading/formato';

export interface RepoCommitsBarChartProps {
  data: readonly RepoConCommits[];
}

/**
 * Commits por repositorio (estilo tablero): barras horizontales con degradado
 * hacia el color de la serie y un extremo con brillo. Aquí hay identidad
 * categórica real (cada barra es un repo que el lector necesita nombrar), así
 * que usa `assignSeriesColors` (8 colores fijos + «Otros» desde el 9.º). La
 * cifra y el nombre van en tinta; el color solo en la marca y la barra.
 */
export function RepoCommitsBarChart({ data }: RepoCommitsBarChartProps) {
  const filas = useMemo(
    () =>
      assignSeriesColors(
        data.filter((d) => d.commits > 0),
        (d) => d.repo,
      ).map((serie) => ({
        nombre: serie.key,
        corto: serie.isOther ? serie.key : serie.key.split('/').pop() || serie.key,
        commits: serie.items.reduce((s, it) => s + it.commits, 0),
        color: serie.color,
      })),
    [data],
  );

  if (filas.length === 0) {
    return (
      <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
        Sin commits en ningún repositorio en los últimos 30 días.
      </p>
    );
  }

  const max = Math.max(1, ...filas.map((f) => f.commits));
  const total = filas.reduce((s, f) => s + f.commits, 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-admin-ink">Commits por repositorio</h3>
        <p className="mt-1 text-xs font-medium text-text-muted">Últimos 30 días · {entero(total)} commits en total.</p>
      </div>

      <ul
        role="img"
        aria-label={`Commits por repositorio, últimos 30 días: ${filas.map((f) => `${f.corto} ${f.commits}`).join(', ')}`}
        className="flex flex-col gap-3.5"
      >
        {filas.map((f) => (
          <li key={f.nombre} className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="flex min-w-0 items-center gap-2">
                <span data-marca aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ backgroundColor: f.color }} />
                <span className="truncate font-medium text-admin-ink" title={f.nombre}>
                  {f.corto}
                </span>
              </span>
              <span className="shrink-0 font-bold tabular-nums text-admin-ink">{f.commits}</span>
            </div>
            <div className="h-2.5 rounded-full bg-admin-line/40">
              <div
                data-barra
                className="relative h-full rounded-full"
                style={{
                  width: `${Math.max(2, (f.commits / max) * 100)}%`,
                  background: `linear-gradient(90deg, color-mix(in srgb, ${f.color} 20%, transparent), ${f.color})`,
                }}
              >
                <span
                  data-extremo
                  aria-hidden="true"
                  className="absolute right-0 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full"
                  style={{ backgroundColor: f.color, filter: `drop-shadow(0 0 5px ${f.color})` }}
                />
              </div>
            </div>
          </li>
        ))}
      </ul>

      <div className="sr-only">
        <table>
          <caption>Commits por repositorio, últimos 30 días</caption>
          <thead>
            <tr>
              <th scope="col">Repositorio</th>
              <th scope="col">Commits</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.nombre}>
                <th scope="row">{f.nombre}</th>
                <td>{f.commits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
