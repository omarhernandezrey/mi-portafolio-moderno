'use client';

import React, { useId, useMemo, useState } from 'react';
import { Segmented } from '@/components/admin/ui';
import type { SerieDiaria } from '@/lib/metrics/github-summary';
import { mediaMovil, sumarCommits } from '@/lib/metrics/series';
import { EtiquetaEje, cajaDeFecha, tapaMarca } from './trading/EtiquetaEje';
import { GlowFilter } from './trading/GlowFilter';
import { PuntoVivo } from './trading/PuntoVivo';
import { escalaBonita, marcasDeFecha } from './trading/escala';
import { decimal, entero, fechaCorta, fechaLarga, idSvg } from './trading/formato';
import { CLASE_SIN_MEDIR, useAnchoContenedor } from './trading/useAnchoContenedor';

export interface ActividadTradingChartProps {
  /** Actividad diaria combinada, en orden cronológico (hasta 90 días). */
  data: readonly SerieDiaria[];
}

type Ventana = 30 | 90;
const VENTANAS: readonly { value: Ventana; label: string }[] = [
  { value: 30, label: '30 d' },
  { value: 90, label: '90 d' },
];

const ALTO = 244;
/** `der` es el margen del eje de valores: va a la derecha, como en un terminal de mercado. */
const PAD = { izq: 8, der: 60, sup: 12, inf: 24 } as const;
const ALTO_VOLUMEN = 40;
const SEPARACION = 14;
/** Una marca del eje a menos de esto de la etiqueta del último valor se calla: se pisarían. */
const HOLGURA_ETIQUETA = 13;

/**
 * Gráfica principal del panel: media móvil de 7 días (área y línea con brillo)
 * sobre las barras de commits de cada día. El eje de valores va a la derecha,
 * con el último valor marcado sobre él; al explorar, una cruz lleva la lectura
 * a los dos ejes y la fila de lectura dice el día. El total y su variación no
 * se repiten aquí: los da la tarjeta KPI de cabecera. Datos: la serie real de
 * `resumen.actividadReciente`; la media móvil usa los días previos reales.
 */
export function ActividadTradingChart({ data }: ActividadTradingChartProps) {
  const [ventana, setVentana] = useState<Ventana>(30);
  const [indice, setIndice] = useState<number | null>(null);
  const [ref, ancho, medido] = useAnchoContenedor<HTMLDivElement>();
  const idBase = useId();
  const idArea = idSvg(idBase, 'area');
  const idBrillo = idSvg(idBase, 'brillo');

  const n = Math.min(ventana, data.length);
  const total = sumarCommits(data, ventana);

  const { visibles, mm } = useMemo(() => {
    const todas = mediaMovil(data.map((d) => d.commits), 7);
    return { visibles: data.slice(data.length - n), mm: todas.slice(todas.length - n) };
  }, [data, n]);

  if (data.length === 0) {
    return (
      <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
        Sin actividad registrada en los últimos días: la gráfica aparecerá con la próxima captura del cron de GitHub.
      </p>
    );
  }

  const altoLinea = ALTO - PAD.sup - PAD.inf - ALTO_VOLUMEN - SEPARACION;
  const baseVolumen = ALTO - PAD.inf;
  const bordeEje = ancho - PAD.der;
  const anchoUtil = Math.max(1, bordeEje - PAD.izq);
  const paso = n > 1 ? anchoUtil / (n - 1) : 0;
  const escala = escalaBonita(Math.max(...mm));
  const maxVolumen = Math.max(1, ...visibles.map((d) => d.commits));

  const xDe = (i: number) => PAD.izq + (n > 1 ? i * paso : anchoUtil / 2);
  const yLinea = (v: number) => PAD.sup + altoLinea - (v / escala.max) * altoLinea;
  const puntos = mm.map((v, i) => ({ x: xDe(i), y: yLinea(v) }));
  const trazo = puntos.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const base = PAD.sup + altoLinea;
  const area = `${trazo} L${puntos[puntos.length - 1].x.toFixed(1)} ${base} L${puntos[0].x.toFixed(1)} ${base} Z`;
  const ultimo = puntos[puntos.length - 1];
  const mmUltima = mm[mm.length - 1];
  const anchoBarra = Math.max(2, Math.min(14, (n > 1 ? paso : anchoUtil) * 0.6));
  const marcasX = marcasDeFecha(n, paso, 56).filter((i) => xDe(i) >= 20);

  const marcaDeValor = (v: number) => (v === 0 ? '0' : escala.decimales === 0 ? entero(v) : decimal(v, escala.decimales));

  function indiceDesdeX(clientX: number, rect: DOMRect): number {
    if (n <= 1) return 0;
    const escalaPx = rect.width > 0 ? ancho / rect.width : 1;
    const x = (clientX - rect.left) * escalaPx - PAD.izq;
    return Math.min(n - 1, Math.max(0, Math.round(x / paso)));
  }

  function alTeclado(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft') setIndice((i) => Math.max(0, (i ?? n - 1) - 1));
    else if (e.key === 'ArrowRight') setIndice((i) => Math.min(n - 1, (i ?? n - 1) + 1));
    else if (e.key === 'Home') setIndice(0);
    else if (e.key === 'End') setIndice(n - 1);
    else if (e.key === 'Escape') setIndice(null);
    else return;
    e.preventDefault();
  }

  const etiquetaGrafica = `Commits por día de los últimos ${n} días: ${total} en total; media móvil de 7 días hoy en ${decimal(mmUltima)} por día`;
  const activo = indice !== null && indice < n ? indice : null;
  const leido = activo ?? n - 1;
  const dia = visibles[leido];
  // La etiqueta del cursor manda sobre el eje: las marcas que pisaría no se pintan.
  const cajaCursor = activo === null ? null : cajaDeFecha(xDe(activo), fechaCorta(visibles[activo].fecha), [0, ancho]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-admin-ink">Actividad diaria</h3>
          <p className="mt-1 text-xs font-medium text-text-muted">Commits por día · últimos {n} días</p>
        </div>
        <Segmented
          ariaLabel="Ventana de tiempo"
          options={VENTANAS}
          value={ventana}
          onChange={(v) => {
            setVentana(v);
            setIndice(null);
          }}
        />
      </div>

      {/* Fila de lectura: en reposo dice el último día; al explorar, el día bajo la cruz.
          Va fuera del trazado para no tapar datos ni quedar debajo del dedo. */}
      <p
        data-lectura={activo === null ? 'ultimo' : 'cursor'}
        data-testid={activo === null ? undefined : 'actividad-tooltip'}
        className="flex min-h-5 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs font-medium text-text-muted"
      >
        <span className="font-bold text-admin-ink">{fechaCorta(dia.fecha)}</span>{' '}
        <span>
          <span className="font-semibold tabular-nums text-admin-ink">{dia.commits}</span> commits
        </span>{' '}
        <span>
          media <span className="font-semibold tabular-nums text-admin-ink">{decimal(mm[leido])}</span> /día
        </span>
      </p>

      <div ref={ref} className={medido ? 'relative' : `relative ${CLASE_SIN_MEDIR}`}>
        <svg width={ancho} height={ALTO} viewBox={`0 0 ${ancho} ${ALTO}`} role="img" aria-label={etiquetaGrafica} className="block">
          <defs>
            <linearGradient id={idArea} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.42" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
            <GlowFilter id={idBrillo} ancho={ancho} alto={ALTO} radio={7} />
          </defs>

          {marcasX.map((i) => (
            <line key={`v${i}`} x1={xDe(i)} x2={xDe(i)} y1={PAD.sup} y2={baseVolumen} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray="2 4" />
          ))}

          <g data-eje-valores>
            {escala.ticks.map((v) => {
              const y = yLinea(v);
              return (
                <g key={v}>
                  <line x1={PAD.izq} x2={bordeEje} y1={y} y2={y} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : '2 4'} />
                  {Math.abs(y - ultimo.y) >= HOLGURA_ETIQUETA && (
                    <text x={bordeEje + 8} y={y + 3.5} textAnchor="start" fontSize={11} className="fill-text-muted tabular-nums">
                      {marcaDeValor(v)}
                    </text>
                  )}
                </g>
              );
            })}
          </g>
          <line x1={bordeEje} x2={bordeEje} y1={PAD.sup} y2={baseVolumen} stroke="var(--chart-grid)" strokeWidth={1} />

          {ventana === 90 && n > 30 && (
            <g data-banda-30>
              <rect x={xDe(n - 30)} y={PAD.sup} width={xDe(n - 1) - xDe(n - 30)} height={baseVolumen - PAD.sup} fill="var(--chart-1)" opacity={0.06} />
              <text x={xDe(n - 30) + 6} y={PAD.sup + 10} fontSize={11} className="fill-text-muted">
                últimos 30 d
              </text>
            </g>
          )}

          {visibles.map((d, i) => {
            const h = Math.max(d.commits > 0 ? 1.5 : 0, (d.commits / maxVolumen) * ALTO_VOLUMEN);
            return (
              <rect
                key={d.fecha}
                x={xDe(i) - anchoBarra / 2}
                y={baseVolumen - h}
                width={anchoBarra}
                height={h}
                rx={1.5}
                fill="var(--chart-1)"
                opacity={activo === i ? 0.9 : 0.38}
              />
            );
          })}

          <path d={area} fill={`url(#${idArea})`} />
          {/* Brillo: copia estática con filtro (aparece con fundido). El desenfoque no se
              repinta mientras el trazo se dibuja: el trazo animado de encima va sin filtro. */}
          <path
            d={trazo}
            className="tr-aparece"
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth={4.5}
            strokeLinecap="round"
            strokeLinejoin="round"
            filter={`url(#${idBrillo})`}
          />
          <path
            d={trazo}
            pathLength={1}
            className="tr-trazo"
            fill="none"
            stroke="color-mix(in srgb, var(--chart-1) 65%, var(--admin-ink))"
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {marcasX.map((i) =>
            cajaCursor && tapaMarca(xDe(i), fechaCorta(visibles[i].fecha), cajaCursor) ? null : (
              <text key={`f${i}`} data-marca-fecha x={xDe(i)} y={baseVolumen + 15} fontSize={11} textAnchor="middle" className="fill-text-muted">
                {fechaCorta(visibles[i].fecha)}
              </text>
            ),
          )}

          <PuntoVivo
            x={ultimo.x}
            y={ultimo.y}
            etiqueta={`${decimal(mmUltima)} /día`}
            idBrillo={idBrillo}
            eje={{ x: bordeEje + 8, fin: ancho }}
          />

          {activo !== null && (
            <g data-cruz>
              <line x1={xDe(activo)} x2={xDe(activo)} y1={PAD.sup} y2={baseVolumen} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={PAD.izq} x2={bordeEje} y1={puntos[activo].y} y2={puntos[activo].y} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <circle cx={puntos[activo].x} cy={puntos[activo].y} r={4.5} fill="var(--chart-1)" stroke="var(--admin-surface)" strokeWidth={2} />
              <EtiquetaEje nombre="cursor-valor" eje="valores" x={bordeEje + 8} y={puntos[activo].y} texto={decimal(mm[activo])} limites={[0, ancho]} />
              <EtiquetaEje nombre="cursor-fecha" eje="fechas" x={xDe(activo)} y={baseVolumen + 3} texto={fechaCorta(visibles[activo].fecha)} limites={[0, ancho]} />
            </g>
          )}
        </svg>

        {/* Capa de exploración: puntero, dedo y teclado. `pan-y` deja pasar el scroll vertical. */}
        <div
          role="slider"
          tabIndex={0}
          aria-label="Explorar la serie día a día"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={leido}
          aria-valuetext={`${fechaLarga(dia.fecha)}: ${dia.commits} commits`}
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
          <svg aria-hidden="true" width={14} height={10}>
            <line x1={1.5} x2={12.5} y1={5} y2={5} stroke="var(--chart-1)" strokeWidth={2.5} strokeLinecap="round" />
          </svg>
          Media de 7 días
        </li>
        <li className="flex items-center gap-1.5">
          <svg aria-hidden="true" width={10} height={10}>
            <rect x={2} y={0.5} width={6} height={9.5} rx={1.5} fill="var(--chart-1)" opacity={0.55} />
          </svg>
          Commits del día
        </li>
      </ul>

      <div className="sr-only">
        <table>
          <caption>Commits por día, últimos {n} días</caption>
          <thead>
            <tr>
              <th scope="col">Fecha</th>
              <th scope="col">Commits</th>
              <th scope="col">Media móvil de 7 días</th>
            </tr>
          </thead>
          <tbody>
            {visibles.map((d, i) => (
              <tr key={d.fecha}>
                <th scope="row">{fechaLarga(d.fecha)}</th>
                <td>{d.commits}</td>
                <td>{decimal(mm[i])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
