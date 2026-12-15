'use client';

import React, { useId, useMemo, useState } from 'react';
import type { SerieDiaria } from '@/lib/metrics/github-summary';
import { velasSemanales } from '@/lib/metrics/series';
import { GlowFilter } from './trading/GlowFilter';
import { entero, fechaCorta, fechaLarga, idSvg } from './trading/formato';
import { useAnchoContenedor } from './trading/useAnchoContenedor';

export interface VelasSemanalesChartProps {
  /** Actividad diaria combinada, en orden cronológico. */
  data: readonly SerieDiaria[];
}

const SEMANAS = 13;
const ALTO = 200;
const PAD = { izq: 28, der: 10, sup: 12, inf: 22 } as const;

/**
 * Velas semanales (estilo tablero): cada vela resume 7 días de la serie real
 * — apertura = primer día, cierre = último, mecha = día más y menos activo.
 * Rotulada «Commits por semana»: no hay precios. Una sola serie, así que
 * todo va en `--chart-1`; la dirección se distingue por forma (relleno /
 * hueco) y se explica en texto, nunca con colores de estado.
 */
export function VelasSemanalesChart({ data }: VelasSemanalesChartProps) {
  const [indice, setIndice] = useState<number | null>(null);
  const [ref, ancho] = useAnchoContenedor<HTMLDivElement>();
  const idBrillo = idSvg(useId(), 'brillo');
  const velas = useMemo(() => velasSemanales(data, SEMANAS), [data]);

  const cabecera = (
    <div className="min-w-0">
      <h3 className="text-sm font-bold text-admin-ink">Commits por semana</h3>
      <p className="mt-1 text-xs font-medium text-text-muted">Cada vela resume 7 días; la última termina hoy.</p>
    </div>
  );

  if (velas.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        {cabecera}
        <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
          Hacen falta al menos 7 días de actividad para dibujar una semana.
        </p>
      </div>
    );
  }

  const n = velas.length;
  const altoUtil = ALTO - PAD.sup - PAD.inf;
  const anchoUtil = Math.max(1, ancho - PAD.izq - PAD.der);
  const ranura = anchoUtil / n;
  const anchoCuerpo = Math.max(4, Math.min(20, ranura * 0.55));
  const max = Math.max(1, ...velas.map((v) => v.maximo));
  const y = (v: number) => PAD.sup + altoUtil - (v / max) * altoUtil;
  const xCentro = (i: number) => PAD.izq + ranura * (i + 0.5);
  const ticks = [...new Set([0, Math.round(max / 2), max])];
  const total = velas.reduce((s, v) => s + v.total, 0);
  const activo = indice;
  const velaActiva = activo !== null ? velas[activo] : null;
  const tooltipIzq = activo !== null ? Math.min(Math.max(xCentro(activo), 84), Math.max(84, ancho - 84)) : 0;

  function indiceDesdeX(clientX: number, rect: DOMRect): number {
    const escala = rect.width > 0 ? ancho / rect.width : 1;
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - rect.left) * escala - PAD.izq) / ranura)));
  }

  function alTeclado(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft') setIndice((i) => Math.max(0, (i ?? n) - 1));
    else if (e.key === 'ArrowRight') setIndice((i) => Math.min(n - 1, (i ?? n - 2) + 1));
    else if (e.key === 'Home') setIndice(0);
    else if (e.key === 'End') setIndice(n - 1);
    else if (e.key === 'Escape') setIndice(null);
    else return;
    e.preventDefault();
  }

  return (
    <div className="flex flex-col gap-4">
      {cabecera}

      <div ref={ref} className="relative">
        <svg
          width={ancho}
          height={ALTO}
          viewBox={`0 0 ${ancho} ${ALTO}`}
          role="img"
          aria-label={`Commits por semana, últimas ${n} semanas: ${entero(total)} en total`}
          className="block"
        >
          <defs>
            <GlowFilter id={idBrillo} ancho={ancho} alto={ALTO} radio={5} />
          </defs>

          {ticks.map((v) => (
            <g key={v}>
              <line x1={PAD.izq} x2={ancho - PAD.der} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : '2 4'} />
              <text x={PAD.izq - 6} y={y(v) + 3} textAnchor="end" fontSize={10} className="fill-text-muted tabular-nums">
                {v}
              </text>
            </g>
          ))}

          {velas.map((v, i) => {
            const sube = v.cierre >= v.apertura;
            const arriba = y(Math.max(v.apertura, v.cierre));
            const alto = Math.max(2, y(Math.min(v.apertura, v.cierre)) - arriba);
            const ultima = i === n - 1;
            return (
              <g
                key={v.desde}
                data-vela={sube ? 'sube' : 'baja'}
                opacity={activo === null || activo === i ? 1 : 0.55}
                filter={ultima ? `url(#${idBrillo})` : undefined}
              >
                <line x1={xCentro(i)} x2={xCentro(i)} y1={y(v.maximo)} y2={y(v.minimo)} stroke="var(--chart-1)" strokeWidth={1.5} strokeLinecap="round" />
                <rect
                  x={xCentro(i) - anchoCuerpo / 2}
                  y={arriba}
                  width={anchoCuerpo}
                  height={alto}
                  rx={2}
                  fill={sube ? 'var(--chart-1)' : 'var(--admin-surface)'}
                  stroke="var(--chart-1)"
                  strokeWidth={1.5}
                />
              </g>
            );
          })}

          {velas.map((v, i) =>
            i % 3 === n % 3 || i === n - 1 ? (
              <text key={v.desde} x={xCentro(i)} y={ALTO - 6} fontSize={10} textAnchor="middle" className="fill-text-muted">
                {fechaCorta(v.desde)}
              </text>
            ) : null,
          )}

          {activo !== null && (
            <line x1={xCentro(activo)} x2={xCentro(activo)} y1={PAD.sup} y2={PAD.sup + altoUtil} stroke="var(--chart-axis)" strokeWidth={1} />
          )}
        </svg>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Explorar las semanas"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={activo ?? n - 1}
          aria-valuetext={`Semana del ${fechaLarga(velas[activo ?? n - 1].desde)}: ${velas[activo ?? n - 1].total} commits`}
          className="absolute inset-0 cursor-crosshair rounded-field"
          style={{ touchAction: 'pan-y' }}
          onPointerMove={(e) => setIndice(indiceDesdeX(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerDown={(e) => setIndice(indiceDesdeX(e.clientX, e.currentTarget.getBoundingClientRect()))}
          onPointerLeave={(e) => {
            if (e.pointerType !== 'touch') setIndice(null);
          }}
          onFocus={() => setIndice((i) => i ?? n - 1)}
          onBlur={() => setIndice(null)}
          onKeyDown={alTeclado}
        />

        {velaActiva && (
          <div
            data-testid="velas-tooltip"
            className="pointer-events-none absolute top-0 z-10 rounded-field border border-admin-line bg-admin-raised px-2.5 py-1.5 text-xs shadow-e2"
            style={{ left: tooltipIzq, transform: 'translateX(-50%)' }}
          >
            <p className="font-bold tabular-nums text-admin-ink">{velaActiva.total} commits</p>
            <p className="text-text-muted">Semana del {fechaCorta(velaActiva.desde)}</p>
            <p className="tabular-nums text-text-muted">
              abre {velaActiva.apertura} · cierra {velaActiva.cierre} · máx {velaActiva.maximo} · mín {velaActiva.minimo}
            </p>
          </div>
        )}
      </div>

      <ul className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs font-medium text-text-muted">
        <li className="flex items-center gap-1.5">
          <svg aria-hidden="true" width={10} height={10}>
            <rect x={1} y={1} width={8} height={8} rx={2} fill="var(--chart-1)" stroke="var(--chart-1)" strokeWidth={1.5} />
          </svg>
          Relleno: cierra igual o por encima de como abrió
        </li>
        <li className="flex items-center gap-1.5">
          <svg aria-hidden="true" width={10} height={10}>
            <rect x={1} y={1} width={8} height={8} rx={2} fill="none" stroke="var(--chart-1)" strokeWidth={1.5} />
          </svg>
          Hueco: cierra por debajo
        </li>
      </ul>

      <div className="sr-only">
        <table>
          <caption>Commits por semana, últimas {n} semanas</caption>
          <thead>
            <tr>
              <th scope="col">Semana desde</th>
              <th scope="col">Total</th>
              <th scope="col">Apertura</th>
              <th scope="col">Cierre</th>
              <th scope="col">Máximo</th>
              <th scope="col">Mínimo</th>
            </tr>
          </thead>
          <tbody>
            {velas.map((v) => (
              <tr key={v.desde}>
                <th scope="row">{fechaLarga(v.desde)}</th>
                <td>{v.total}</td>
                <td>{v.apertura}</td>
                <td>{v.cierre}</td>
                <td>{v.maximo}</td>
                <td>{v.minimo}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
