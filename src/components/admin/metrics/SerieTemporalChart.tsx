'use client';

import React, { useId, useMemo, useState } from 'react';
import { Segmented } from '@/components/admin/ui';
import type { PuntoTemporal } from '@/lib/metrics/agrupar';
import { EtiquetaEje, anchoEtiqueta, cajaDeFecha, tapaMarca } from './trading/EtiquetaEje';
import { GlowFilter } from './trading/GlowFilter';
import { PuntoVivo } from './trading/PuntoVivo';
import { escalaBonita, marcasDeFecha } from './trading/escala';
import { entero, fechaCorta, fechaLarga, idSvg, mesCorto, mesLargo } from './trading/formato';
import { CLASE_SIN_MEDIR, useAnchoContenedor } from './trading/useAnchoContenedor';

export type Granularidad = 'dia' | 'semana' | 'mes';

/** Una forma de agrupar la misma medida: por día, por semana o por mes. */
export interface VistaDeSerie {
  clave: string;
  /** Texto del segmento del selector: «Día», «Semana», «Mes». */
  etiqueta: string;
  granularidad: Granularidad;
  /** Serie continua en orden cronológico, con sus ceros. */
  data: readonly PuntoTemporal[];
}

/** Cómo se escribe un valor. Es un dato y no una función: lo pasa una página de servidor. */
export type FormatoDeValor = { tipo: 'entero' } | { tipo: 'moneda'; moneda: string };

export interface SerieTemporalChartProps {
  titulo: string;
  subtitulo?: string;
  /** Al menos una. Con varias aparece el selector «Agrupar por». */
  vistas: readonly VistaDeSerie[];
  /** Singular y plural de lo que se cuenta («lead», «leads»). En moneda no hace falta. */
  unidad?: readonly [string, string];
  formato?: FormatoDeValor;
  /** `barras` para conteos por periodo; `area` para una medida que se lee como tendencia. */
  forma?: 'barras' | 'area';
  /** Qué decir cuando el periodo no tiene registros. */
  mensajeVacio?: string;
  /** Nivel del encabezado: 3 dentro de una sección ya titulada, 2 si la gráfica es la sección. */
  nivel?: 2 | 3;
}

const ALTO = 212;
const PAD = { izq: 8, sup: 12, inf: 24 } as const;
/** Margen mínimo del eje de valores; crece si las marcas (importes) no caben. */
const EJE_MINIMO = 44;
const HOLGURA_ETIQUETA = 13;
const SEPARACION_FECHAS = 56;
const FORMATO_ENTERO: FormatoDeValor = { tipo: 'entero' };

const NOMBRE_DEL_ULTIMO: Record<Granularidad, string> = {
  dia: 'Hoy',
  semana: 'Últimos 7 días',
  mes: 'Este mes',
};
const PERIODO: Record<Granularidad, readonly [string, string]> = {
  dia: ['día', 'días'],
  semana: ['semana', 'semanas'],
  mes: ['mes', 'meses'],
};

const plural = (n: number, formas: readonly [string, string]) => (n === 1 ? formas[0] : formas[1]);

/** Nombre corto de un punto: para la lectura y la etiqueta del cursor. */
function nombreCorto(g: Granularidad, fecha: string): string {
  if (g === 'mes') return mesLargo(fecha);
  return g === 'semana' ? `Semana del ${fechaCorta(fecha)}` : fechaCorta(fecha);
}

function nombreLargo(g: Granularidad, fecha: string): string {
  if (g === 'mes') return mesLargo(fecha);
  return g === 'semana' ? `Semana del ${fechaLarga(fecha)}` : fechaLarga(fecha);
}

/** Marca del eje de fechas. En la vista por meses, enero se rotula con el año: marca el cambio y ocupa poco. */
function marcaDeEje(g: Granularidad, fecha: string): string {
  if (g !== 'mes') return fechaCorta(fecha);
  return fecha.slice(5, 7) === '01' ? fecha.slice(0, 4) : mesCorto(fecha);
}

/** Formateadores del valor: completo para la lectura y abreviado para el eje. */
function crearFormato(formato: FormatoDeValor): { completo: (v: number) => string; eje: (v: number) => string } {
  if (formato.tipo === 'entero') return { completo: entero, eje: entero };
  const abreviado = new Intl.NumberFormat('es-CO', { notation: 'compact', maximumFractionDigits: 1 });
  try {
    const moneda = new Intl.NumberFormat('es-CO', { style: 'currency', currency: formato.moneda, maximumFractionDigits: 0 });
    return { completo: (v) => moneda.format(v), eje: (v) => abreviado.format(v) };
  } catch {
    // Un código de moneda que `Intl` no conoce se escribe tal cual, sin símbolo inventado.
    return { completo: (v) => `${entero(v)} ${formato.moneda}`, eje: (v) => abreviado.format(v) };
  }
}

/**
 * Serie temporal de una sola medida (leads recibidos, importe facturado…) en el
 * lenguaje del tablero: eje de valores a la derecha, último valor marcado sobre
 * él, cruz al explorar y la lectura en una fila fija encima del trazado.
 *
 * Solo dibuja lo que recibe. Quien la usa garantiza que la ventana está
 * completa (una serie hecha con «las últimas 500 filas» no lo está) y le pasa
 * los ceros: un periodo sin registros es un cero real, no un hueco.
 */
export function SerieTemporalChart({
  titulo,
  subtitulo,
  vistas,
  unidad,
  formato = FORMATO_ENTERO,
  forma = 'barras',
  mensajeVacio = 'Sin registros en este periodo.',
  nivel = 3,
}: SerieTemporalChartProps) {
  const Titulo = nivel === 2 ? 'h2' : 'h3';
  const [clave, setClave] = useState(vistas[0]?.clave ?? '');
  const [indice, setIndice] = useState<number | null>(null);
  const [ref, ancho, medido] = useAnchoContenedor<HTMLDivElement>();
  const base = useId();
  const idBrillo = idSvg(base, 'brillo');
  const idArea = idSvg(base, 'area');
  const fmt = useMemo(() => crearFormato(formato), [formato]);

  const vista = vistas.find((v) => v.clave === clave) ?? vistas[0];
  const datos = vista?.data ?? [];
  const granularidad = vista?.granularidad ?? 'dia';
  const n = datos.length;
  const total = datos.reduce((s, p) => s + p.valor, 0);

  const conUnidad = (v: number) => (unidad ? `${fmt.completo(v)} ${plural(v, unidad)}` : fmt.completo(v));

  const cabecera = (
    <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3">
      <div className="min-w-0">
        <Titulo className="text-sm font-bold text-admin-ink">{titulo}</Titulo>
        {subtitulo && <p className="mt-1 text-xs font-medium text-text-muted">{subtitulo}</p>}
      </div>
      {vistas.length > 1 && (
        <Segmented
          ariaLabel="Agrupar por"
          options={vistas.map((v) => ({ value: v.clave, label: v.etiqueta }))}
          value={vista.clave}
          onChange={(valor) => {
            setClave(valor);
            setIndice(null);
          }}
        />
      )}
    </div>
  );

  if (n === 0 || total <= 0) {
    return (
      <div className="flex flex-col gap-3">
        {cabecera}
        <p className="rounded-field border border-dashed border-admin-line bg-admin-raised/30 px-4 py-6 text-center text-xs font-medium text-text-muted">
          {mensajeVacio}
        </p>
      </div>
    );
  }

  const escala = escalaBonita(Math.max(...datos.map((p) => p.valor)), { entera: formato.tipo === 'entero' });
  const ultimo = datos[n - 1];
  const textoUltimo = fmt.eje(ultimo.valor);
  const margenEje = Math.max(EJE_MINIMO, ...escala.ticks.map((v) => anchoEtiqueta(fmt.eje(v)) + 4), anchoEtiqueta(textoUltimo) + 2);
  const altoUtil = ALTO - PAD.sup - PAD.inf;
  const suelo = PAD.sup + altoUtil;
  const bordeEje = ancho - margenEje;
  const anchoUtil = Math.max(1, bordeEje - PAD.izq);
  const ranura = anchoUtil / n;
  const anchoBarra = Math.max(3, Math.min(28, ranura * 0.62));
  const y = (v: number) => PAD.sup + altoUtil - (Math.max(0, v) / escala.max) * altoUtil;
  const xCentro = (i: number) => PAD.izq + ranura * (i + 0.5);
  const activo = indice !== null && indice < n ? indice : null;
  const leido = datos[activo ?? n - 1];
  const yUltimo = y(ultimo.valor);
  const textoCursor = granularidad === 'mes' ? mesCorto(leido.fecha, true) : fechaCorta(leido.fecha);
  const cajaCursor = activo === null ? null : cajaDeFecha(xCentro(activo), textoCursor, [0, ancho]);
  const marcasPosibles =
    granularidad === 'dia'
      ? marcasDeFecha(n, ranura, SEPARACION_FECHAS)
      : datos.map((_, i) => i).filter((i) => (n - 1 - i) % Math.max(1, Math.ceil(SEPARACION_FECHAS / ranura)) === 0);
  // La etiqueta del cursor manda sobre el eje: las marcas que pisaría no se pintan.
  const marcas = marcasPosibles.filter(
    (i) => cajaCursor === null || !tapaMarca(xCentro(i), marcaDeEje(granularidad, datos[i].fecha), cajaCursor),
  );

  const puntos = datos.map((p, i) => `${xCentro(i).toFixed(1)},${y(p.valor).toFixed(1)}`);
  const trazo = `M${puntos.join(' L')}`;
  const relleno = `${trazo} L${xCentro(n - 1).toFixed(1)},${suelo} L${xCentro(0).toFixed(1)},${suelo} Z`;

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

      {/* Fila de lectura: el último punto y el total en reposo; el punto bajo la cruz al explorar. */}
      <p
        data-lectura={activo === null ? 'ultimo' : 'cursor'}
        className="flex min-h-10 flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs font-medium text-text-muted sm:min-h-5"
      >
        <span className="font-bold text-admin-ink">
          {activo === null ? NOMBRE_DEL_ULTIMO[granularidad] : nombreCorto(granularidad, leido.fecha)}
        </span>{' '}
        <span>
          <span className="font-semibold tabular-nums text-admin-ink">{fmt.completo(leido.valor)}</span>
          {unidad && ` ${plural(leido.valor, unidad)}`}
        </span>{' '}
        {activo === null && (
          <span className="tabular-nums">
            {fmt.completo(total)} en {n} {plural(n, PERIODO[granularidad])}
          </span>
        )}
      </p>

      <div ref={ref} className={medido ? 'relative' : `relative ${CLASE_SIN_MEDIR}`}>
        <svg
          width={ancho}
          height={ALTO}
          viewBox={`0 0 ${ancho} ${ALTO}`}
          role="img"
          aria-label={`${titulo}: ${conUnidad(total)} en ${n} ${plural(n, PERIODO[granularidad])}`}
          className="block"
        >
          <defs>
            <GlowFilter id={idBrillo} ancho={ancho} alto={ALTO} radio={4} />
            <linearGradient id={idArea} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.36" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
          </defs>

          <g data-eje-valores>
            {escala.ticks.map((v) => (
              <g key={v}>
                <line x1={PAD.izq} x2={bordeEje} y1={y(v)} y2={y(v)} stroke="var(--chart-grid)" strokeWidth={1} strokeDasharray={v === 0 ? undefined : '2 4'} />
                {Math.abs(y(v) - yUltimo) >= HOLGURA_ETIQUETA && (
                  <text x={bordeEje + 8} y={y(v) + 3.5} textAnchor="start" fontSize={11} className="fill-text-muted tabular-nums">
                    {fmt.eje(v)}
                  </text>
                )}
              </g>
            ))}
          </g>
          <line x1={bordeEje} x2={bordeEje} y1={PAD.sup} y2={suelo} stroke="var(--chart-grid)" strokeWidth={1} />

          {forma === 'area' ? (
            <g>
              <path data-area d={relleno} fill={`url(#${idArea})`} />
              <path
                data-linea
                d={trazo}
                fill="none"
                stroke="var(--chart-1)"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                filter={`url(#${idBrillo})`}
              />
            </g>
          ) : (
            datos.map((p, i) => {
              if (p.valor <= 0) return null;
              const arriba = y(p.valor);
              return (
                <rect
                  key={p.fecha}
                  data-barra
                  x={xCentro(i) - anchoBarra / 2}
                  y={Math.min(arriba, suelo - 2)}
                  width={anchoBarra}
                  height={Math.max(2, suelo - arriba)}
                  rx={2}
                  fill="var(--chart-1)"
                  opacity={activo === null || activo === i ? 1 : 0.5}
                  filter={i === n - 1 ? `url(#${idBrillo})` : undefined}
                />
              );
            })
          )}

          {marcas.map((i) => (
            <text key={datos[i].fecha} data-marca-fecha x={xCentro(i)} y={suelo + 15} fontSize={11} textAnchor="middle" className="fill-text-muted">
              {marcaDeEje(granularidad, datos[i].fecha)}
            </text>
          ))}

          {forma === 'area' ? (
            <PuntoVivo x={xCentro(n - 1)} y={yUltimo} etiqueta={textoUltimo} idBrillo={idBrillo} eje={{ x: bordeEje + 2, fin: ancho }} />
          ) : (
            <>
              <line
                data-linea-ultimo
                x1={xCentro(n - 1) + anchoBarra / 2 + 2}
                x2={bordeEje + 2}
                y1={yUltimo}
                y2={yUltimo}
                stroke="var(--chart-1)"
                strokeWidth={1}
                strokeDasharray="2 3"
                opacity={0.75}
              />
              <EtiquetaEje nombre="ultimo" eje="valores" x={bordeEje + 2} y={yUltimo} texto={textoUltimo} limites={[0, ancho]} />
            </>
          )}

          {activo !== null && (
            <g data-cruz>
              <line x1={xCentro(activo)} x2={xCentro(activo)} y1={PAD.sup} y2={suelo} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              <line x1={PAD.izq} x2={bordeEje} y1={y(leido.valor)} y2={y(leido.valor)} stroke="var(--chart-axis)" strokeWidth={1} strokeDasharray="3 3" />
              {forma === 'area' && (
                <circle cx={xCentro(activo)} cy={y(leido.valor)} r={4} fill="var(--chart-1)" stroke="var(--admin-surface)" strokeWidth={2} />
              )}
              <EtiquetaEje nombre="cursor-valor" eje="valores" x={bordeEje + 2} y={y(leido.valor)} texto={fmt.eje(leido.valor)} limites={[0, ancho]} />
              <EtiquetaEje
                nombre="cursor-fecha"
                eje="fechas"
                x={xCentro(activo)}
                y={suelo + 3}
                texto={textoCursor}
                limites={[0, ancho]}
              />
            </g>
          )}
        </svg>

        <div
          role="slider"
          tabIndex={0}
          aria-label="Explorar la serie"
          aria-valuemin={0}
          aria-valuemax={n - 1}
          aria-valuenow={activo ?? n - 1}
          aria-valuetext={`${nombreLargo(granularidad, leido.fecha)}: ${conUnidad(leido.valor)}`}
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

      <div className="sr-only">
        <table>
          <caption>
            {titulo}, por {PERIODO[granularidad][0]}
          </caption>
          <thead>
            <tr>
              <th scope="col">{granularidad === 'mes' ? 'Mes' : granularidad === 'semana' ? 'Semana' : 'Día'}</th>
              <th scope="col">{unidad ? unidad[1] : 'Importe'}</th>
            </tr>
          </thead>
          <tbody>
            {datos.map((p) => (
              <tr key={p.fecha}>
                <th scope="row">{nombreLargo(granularidad, p.fecha)}</th>
                <td>{fmt.completo(p.valor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
