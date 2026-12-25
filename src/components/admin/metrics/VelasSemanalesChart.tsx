'use client';

import React, { useId, useMemo, useState } from 'react';
import type { SerieDiaria } from '@/lib/metrics/github-summary';
import { velasSemanales } from '@/lib/metrics/series';
import { EtiquetaEje, cajaDeFecha, tapaMarca } from './trading/EtiquetaEje';
import { GlowFilter } from './trading/GlowFilter';
import { escalaBonita } from './trading/escala';
import { entero, fechaCorta, fechaLarga, idSvg } from './trading/formato';
import { CLASE_SIN_MEDIR, useAnchoContenedor } from './trading/useAnchoContenedor';

export interface VelasSemanalesChartProps {
  /** Actividad diaria combinada, en orden cronológico. */
  data: readonly SerieDiaria[];
}

const SEMANAS = 13;
const ALTO = 212;
/** `der` es el margen del eje de valores, a la derecha como en la gráfica principal. */
const PAD = { izq: 8, der: 44, sup: 12, inf: 24 } as const;
const HOLGURA_ETIQUETA = 13;
/** Separación mínima entre etiquetas de fecha. */
const SEPARACION_FECHAS = 56;

/**
 * Velas semanales (estilo tablero): cada vela resume 7 días de la serie real
 * — apertura = primer día, cierre = último, mecha = día más y menos activo.
 * Rotulada «Commits por semana»: no hay precios. Una sola serie, así que
 * todo va en `--chart-1`; la dirección se distingue por forma (relleno /
 * hueco) y se explica en texto, nunca con colores de estado. El eje de valores
 * va a la derecha con el cierre de la última semana marcado sobre él.
 */
export function VelasSemanalesChart({ data }: VelasSemanalesChartProps) {
  const [indice, setIndice] = useState<number | null>(null);
  const [ref, ancho, medido] = useAnchoContenedor<HTMLDivElement>();
  const idBrillo = idSvg(useId(), 'brillo');
  const velas = useMemo(() => velasSemanales(data, SEMANAS), [data]);

  const cabecera = (
    <div className="min-w-0">
      <h3 className="text-sm font-bold text-admin-ink">Commits por semana</h3>
      <p className="mt-1 text-xs font-medium text-text-muted">Cada vela resume 7 días de commits diarios; la última termina hoy.</p>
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
  const base = PAD.sup + altoUtil;
  const bordeEje = ancho - PAD.der;
  const anchoUtil = Math.max(1, bordeEje - PAD.izq);
  const ranura = anchoUtil / n;
  const anchoCuerpo = Math.max(4, Math.min(20, ranura * 0.55));
  const escala = escalaBonita(Math.max(...velas.map((v) => v.maximo)), { entera: true });
  const y = (v: number) => PAD.sup + altoUtil - (v / escala.max) * altoUtil;
  const xCentro = (i: number) => PAD.izq + ranura * (i + 0.5);
  const total = velas.reduce((s, v) => s + v.total, 0);
  const activo = indice !== null && indice < n ? indice : null;
  const leida = velas[activo ?? n - 1];
  const ultima = velas[n - 1];
  const yUltimo = y(ultima.cierre);
  const cadaFecha = Math.max(1, Math.ceil(SEPARACION_FECHAS / ranura));
  // La etiqueta del cursor manda sobre el eje: las marcas que pisaría no se pintan.
  const cajaCursor = activo === null ? null : cajaDeFecha(xCentro(activo), fechaCorta(velas[activo].desde), [0, ancho]);

  function indiceDesdeX(clientX: number, rect: DOMRect): number {
    const escalaPx = rect.width > 0 ? ancho / rect.width : 1;
    return Math.min(n - 1, Math.max(0, Math.floor(((clientX - rect.left) * escalaPx - PAD.izq) / ranura)));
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
    <div className="flex flex-col gap-3">
      {cabecera}

      {/* Fila de lectura: la última semana en reposo; la semana bajo la cruz al explorar. */}
      <p
        data-lectura={activo === null ? 'ultimo' : 'cursor'}
        data-testid={activo === null ? undefined : 'velas-tooltip'}
        className="flex min-h-10 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs font-medium text-text-muted sm:min-h-5"
      >
        <span className="font-bold text-admin-ink">
          {activo === null ? 'Última semana' : `Semana del ${fechaCorta(leida.desde)}`}
        </span>{' '}
        <span>
          <span className="font-semibold tabular-nums text-admin-ink">{entero(leida.total)}</span> commits
        </span>{' '}
        <span className="tabular-nums">
          abre {leida.apertura} · cierra {leida.cierre} · máx {leida.maximo} · mín {leida.minimo} al día
        </span>
      </p>

      <div ref={ref} className={medido ? 'relative' : `relative ${CLASE_SIN_MEDIR}`}>
        <svg
          width={ancho}
          height={ALTO}
          viewBox={`0 0 ${ancho} ${ALTO}`}
          role="img"
          aria-label={`Commits por semana, últimas ${n} semanas: ${entero(total)} en total`}
          className="block"
        >
          <defs>
            <GlowFilter id={idBrillo} ancho={ancho} alto={ALTO} radio={4} />
          </defs>

          <g data-eje-valores>
            {escala.ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.izq} x2={bordeEje} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : '2 4'} />
                {Math.abs(y(v) - yUltimo) >= HOLGURA_ETIQUETA && (
                  <text x={bordeEje + 8} y={y(v) + 3.5} textAnchor="start" fontSize={11} className="fill-text-muted tabular-nums">
                    {entero(v)}
                  </text>
                )}
              </g>
            ))}
          </g>
          <line x1={bordeEje} x2={bordeEje} y1={PAD.sup} y2={base} stroke="var(--chart-grid)" strokeWidth={1} />

          {velas.map((v, i) => {
            const sube = v.cierre >= v.apertura;
            const arriba = y(Math.max(v.apertura, v.cierre));
            const alto = Math.max(2, y(Math.min(v.apertura, v.cierre)) - arriba);
            return (
              <g
                key={v.desde}
                data-vela={sube ? 'sube' : 'baja'}
                opacity={activo === null || activo === i ? 1 : 0.55}
                filter={i === n - 1 ? `url(#${idBrillo})` : undefined}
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
            (n - 1 - i) % cadaFecha === 0 && !(cajaCursor && tapaMarca(xCentro(i), fechaCorta(v.desde), cajaCursor)) ? (
              <text key={v.desde} data-marca-fecha x={xCentro(i)} y={base + 15} fontSize={11} textAnchor="middle" className="fill-text-muted">
                {fechaCorta(v.desde)}
              </text>
            ) : null,
          )}

          <line
            data-linea-ultimo
            x1={xCentro(n - 1) + anchoCuerpo / 2 + 2}
            x2={bordeEje + 2}
            y1={yUltimo}
            y2={yUltimo}
            stroke="var(--chart-1)"
            strokeWidth={1}
            strokeDasharray="2 3"
            opacity={0.75}
          />
          <EtiquetaEje nombre="ultimo" eje="valores" x={bordeEje + 2} y={yUltimo} texto={entero(ultima.cierre)} limites={[0, ancho]} />

          {activo !== null && (
            <g data-cruz>
              <line x1={xCentro(activo)} x2={xCentro(activo)} y1={PAD.sup} y2={base} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={PAD.izq} x2={bordeEje} y1={y(velas[activo].cierre)} y2={y(velas[activo].cierre)} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <EtiquetaEje nombre="cursor-valor" eje="valores" x={bordeEje + 2} y={y(velas[activo].cierre)} texto={entero(velas[activo].cierre)} limites={[0, ancho]} />
              <EtiquetaEje nombre="cursor-fecha" eje="fechas" x={xCentro(activo)} y={base + 3} texto={fechaCorta(velas[activo].desde)} limites={[0, ancho]} />
            </g>
          )}
        </svg>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Explorar las semanas"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={activo ?? n - 1}
          aria-valuetext={`Semana del ${fechaLarga(leida.desde)}: ${leida.total} commits`}
          className="absolute inset-0 cursor-crosshair rounded-field focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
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
