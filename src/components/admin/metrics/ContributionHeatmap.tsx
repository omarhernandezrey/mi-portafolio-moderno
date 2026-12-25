'use client';

import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { sequentialStep } from '@/lib/charts/palette';
import type { SerieDiaria } from '@/lib/metrics/github-summary';
import { GlowFilter } from './trading/GlowFilter';
import { fechaLarga, idSvg } from './trading/formato';
import { useAnchoContenedor } from './trading/useAnchoContenedor';

export interface ContributionHeatmapProps {
  data: readonly SerieDiaria[];
}

const HUECO = 3;
/** La celda mide entre 12 y 18 px: crece para llenar el ancho y, si no cabe, el mapa se desplaza. */
const PASO_MIN = 12 + HUECO;
const PASO_MAX = 18 + HUECO;
/** Fracción del máximo a partir de la cual un día recibe el brillo suave. */
const UMBRAL_BRILLO = 0.75;

interface Celda {
  fecha: string;
  commits: number;
  col: number;
  fila: number;
}

/**
 * Mapa de calor de contribuciones: una celda por día, en columnas de semana
 * (igual que el calendario de GitHub). El color es `sequentialStep` sobre los
 * días CON actividad; un día sin commits es un hueco neutro, no el paso más
 * claro de la rampa — así «0» no se confunde con «poca actividad». Los días
 * más altos llevan un brillo suave y hoy un halo.
 */
export function ContributionHeatmap({ data }: ContributionHeatmapProps) {
  const [activa, setActiva] = useState<number | null>(null);
  const [scrollRef, anchoCaja, medido] = useAnchoContenedor<HTMLDivElement>(0);
  const pegadoAlFinal = useRef(true);
  const idBrillo = idSvg(useId(), 'brillo');

  const max = Math.max(1, ...data.map((d) => d.commits));

  const { semanas, celdas } = useMemo(() => {
    if (data.length === 0) return { semanas: 0, celdas: [] as Celda[] };
    const porFecha = new Map(data.map((d) => [d.fecha, d.commits]));
    const primera = new Date(`${data[0].fecha}T00:00:00Z`);
    // Retrocede al domingo de esa semana para que todas las columnas empiecen en domingo.
    const inicio = new Date(primera);
    inicio.setUTCDate(inicio.getUTCDate() - inicio.getUTCDay());
    const ultima = new Date(`${data[data.length - 1].fecha}T00:00:00Z`);

    const lista: Celda[] = [];
    const cursor = new Date(inicio);
    let indice = 0;
    while (cursor <= ultima) {
      const fecha = cursor.toISOString().slice(0, 10);
      if (fecha >= data[0].fecha) {
        lista.push({ fecha, commits: porFecha.get(fecha) ?? 0, col: Math.floor(indice / 7), fila: indice % 7 });
      }
      indice += 1;
      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }
    return { semanas: Math.ceil(indice / 7), celdas: lista };
  }, [data]);

  // Arranca mostrando lo más reciente (el final del mapa), no el año pasado.
  // Al cambiar el ancho solo vuelve al final si el lector seguía allí: quien
  // se desplazó a mirar meses anteriores no pierde su sitio al girar el móvil.
  useEffect(() => {
    const el = scrollRef.current;
    if (el && pegadoAlFinal.current) el.scrollLeft = el.scrollWidth;
  }, [scrollRef, semanas, anchoCaja]);

  const alDesplazar = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    pegadoAlFinal.current = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
  };

  if (celdas.length === 0) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-bold text-admin-ink">Mapa de contribuciones</h3>
        <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
          Sin actividad registrada todavía: el mapa se llena con la próxima captura del cron de GitHub.
        </p>
      </div>
    );
  }

  const paso = Math.min(PASO_MAX, Math.max(PASO_MIN, Math.floor(anchoCaja / semanas)));
  const celda = paso - HUECO;
  const ancho = semanas * paso;
  const alto = 7 * paso;
  const hoy = celdas[celdas.length - 1];
  const seleccionada = activa !== null ? celdas[activa] : null;
  const indiceHoy = celdas.length - 1;

  function indiceDesdePunto(clientX: number, clientY: number, rect: DOMRect): number | null {
    const c = Math.floor((clientX - rect.left) / paso);
    const fila = Math.floor((clientY - rect.top) / paso);
    const i = celdas.findIndex((x) => x.col === c && x.fila === fila);
    return i >= 0 ? i : null;
  }

  /** En los huecos (sin celda) se conserva la selección anterior en vez de apagarla. */
  function moverA(i: number | null) {
    if (i !== null) setActiva(i);
  }

  function alTeclado(e: React.KeyboardEvent<HTMLDivElement>) {
    const actual = activa ?? indiceHoy;
    const salto: Record<string, number> = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    if (e.key in salto) setActiva(Math.min(indiceHoy, Math.max(0, actual + salto[e.key])));
    else if (e.key === 'Home') setActiva(0);
    else if (e.key === 'End') setActiva(indiceHoy);
    else if (e.key === 'Escape') setActiva(null);
    else return;
    e.preventDefault();
  }

  const conActividad = celdas.filter((c) => c.commits > 0);
  const total = conActividad.reduce((s, c) => s + c.commits, 0);

  const pintar = (c: Celda) => (
    <rect
      key={c.fecha}
      data-dia={c.fecha}
      data-commits={c.commits}
      x={c.col * paso}
      y={c.fila * paso}
      width={celda}
      height={celda}
      rx={3.5}
      fill={c.commits > 0 ? sequentialStep(c.commits / max) : 'var(--chart-grid)'}
      opacity={seleccionada && seleccionada.fecha !== c.fecha ? 0.7 : 1}
    />
  );

  const brillantes = celdas.filter((c) => c.commits / max >= UMBRAL_BRILLO);
  const resto = celdas.filter((c) => c.commits / max < UMBRAL_BRILLO);

  return (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <h3 className="text-sm font-bold text-admin-ink">Mapa de contribuciones</h3>
        <p className="mt-1 text-xs font-medium text-text-muted">
          Un cuadro por día · {total} commits en {conActividad.length} días con actividad.
        </p>
      </div>

      <div
        ref={scrollRef}
        onScroll={alDesplazar}
        className={medido ? 'overflow-x-auto pb-1' : 'invisible overflow-x-auto pb-1'}
      >
        <div className="relative" style={{ width: ancho, height: alto }}>
          <svg
            viewBox={`0 0 ${ancho} ${alto}`}
            width={ancho}
            height={alto}
            role="img"
            aria-label={`Mapa de contribuciones: un cuadro por día; más claro significa más commits ese día. ${total} commits en ${conActividad.length} días con actividad.`}
            className="block overflow-visible"
          >
            <defs>
              <GlowFilter id={idBrillo} ancho={ancho} alto={alto} radio={4} />
            </defs>
            {resto.map(pintar)}
            <g data-brillo filter={`url(#${idBrillo})`}>
              {brillantes.map(pintar)}
            </g>
            <g data-hoy={hoy.fecha}>
              <rect
                x={hoy.col * paso - 2}
                y={hoy.fila * paso - 2}
                width={celda + 4}
                height={celda + 4}
                rx={5}
                fill="var(--chart-1)"
                opacity={0.3}
              />
              <rect
                x={hoy.col * paso - 1}
                y={hoy.fila * paso - 1}
                width={celda + 2}
                height={celda + 2}
                rx={4.5}
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth={1.5}
              />
            </g>
            {seleccionada && (
              <rect
                x={seleccionada.col * paso - 1}
                y={seleccionada.fila * paso - 1}
                width={celda + 2}
                height={celda + 2}
                rx={4.5}
                fill="none"
                stroke="var(--admin-ink)"
                strokeWidth={1.5}
              />
            )}
          </svg>

          <div
            role="slider"
            tabIndex={0}
            aria-label="Explorar el mapa día a día"
            aria-valuemin={0}
            aria-valuemax={indiceHoy}
            aria-valuenow={activa ?? indiceHoy}
            aria-valuetext={`${fechaLarga(celdas[activa ?? indiceHoy].fecha)}: ${celdas[activa ?? indiceHoy].commits} commits`}
            className="absolute inset-0 cursor-crosshair rounded-field"
            onPointerMove={(e) => {
              if (e.pointerType === 'touch') return;
              moverA(indiceDesdePunto(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()));
            }}
            onPointerDown={(e) => moverA(indiceDesdePunto(e.clientX, e.clientY, e.currentTarget.getBoundingClientRect()))}
            onPointerLeave={(e) => {
              if (e.pointerType !== 'touch') setActiva(null);
            }}
            onFocus={() => setActiva((a) => a ?? indiceHoy)}
            onBlur={() => setActiva(null)}
            onKeyDown={alTeclado}
          />
        </div>
      </div>

      <p data-testid="heatmap-lectura" aria-live="polite" className="min-h-5 text-xs text-text-muted">
        {seleccionada ? (
          <>
            <span className="font-bold tabular-nums text-admin-ink">{seleccionada.commits} commits</span> · {fechaLarga(seleccionada.fecha)}
          </>
        ) : (
          'Toca o pasa el cursor sobre un día para ver sus commits.'
        )}
      </p>

      <div className="flex items-center gap-1.5 font-mono-label text-kicker text-text-muted">
        Menos
        <span aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: 'var(--chart-grid)' }} />
        {[0.15, 0.4, 0.65, 1].map((t) => (
          <span key={t} aria-hidden="true" className="h-3 w-3 rounded-sm" style={{ backgroundColor: sequentialStep(t) }} />
        ))}
        Más
      </div>

      <div className="sr-only">
        <table>
          <caption>Commits por día con actividad</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Commits</th>
            </tr>
          </thead>
          <tbody>
            {[...conActividad].reverse().map((c) => (
              <tr key={c.fecha}>
                <th scope="row">{fechaLarga(c.fecha)}</th>
                <td>{c.commits}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
