'use client';

import React, { useId } from 'react';
import { ChipVariacion } from '@/components/admin/metrics/trading/ChipVariacion';
import { useCuentaHasta } from '@/components/admin/metrics/trading/useCuentaHasta';
import { decimal, entero, idSvg } from '@/components/admin/metrics/trading/formato';
import type { DireccionVariacion } from '@/lib/metrics/series';

type StatTone = 'primary' | 'accent' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatTrend {
  value: string;
  direction?: 'up' | 'down' | 'neutral';
  label?: string;
}

interface StatCardProps {
  title: string;
  value: string;
  icon?: React.ReactNode;
  trend?: string | StatTrend;
  color?: StatTone;
  description?: string;
  sparkline?: number[];
  /** T-27: el KPI protagonista de una vista usa la voz Metric completa. */
  size?: 'default' | 'featured';
  className?: string;
}

// El tono solo se pinta cuando el KPI narra un estado (éxito, aviso, fallo,
// informativo): un filete superior de 1px, nunca un bloque de color. `primary`,
// `accent` y `neutral` no pintan nada — el color de la interfaz no es un dato,
// y la dirección ya la cuenta el chip de variación con su propia etiqueta.
const TONE_LINE: Record<StatTone, string> = {
  primary: '',
  accent: '',
  neutral: '',
  success: 'bg-admin-success/70',
  warning: 'bg-admin-warning/70',
  danger: 'bg-admin-danger/70',
  info: 'bg-admin-info/70',
};

const DIRECCION: Record<NonNullable<StatTrend['direction']>, DireccionVariacion> = {
  up: 'sube',
  down: 'baja',
  neutral: 'igual',
};

/** Cifras enteras (con sufijo opcional, p. ej. «12» o «80%») cuentan hasta su valor; el resto se muestra tal cual. */
function partirEntero(value: string): { numero: number; sufijo: string } | null {
  const m = /^(\d{1,9})(\D*)$/.exec(value);
  if (!m || String(Number(m[1])) !== m[1]) return null;
  return { numero: Number(m[1]), sufijo: m[2] };
}

/**
 * «6 días», «3,5 h»: la cantidad es el dato y va en la monoespaciada; la unidad
 * es texto y va en la sans, más pequeña. «80%» o «$ 4.200» no se parten.
 */
function partirUnidad(value: string): { cantidad: string; unidad: string } | null {
  const m = /^(\d[\d.,]*)\s+(\p{L}[\p{L}\s/.]*)$/u.exec(value);
  return m ? { cantidad: m[1], unidad: m[2] } : null;
}

function Cifra({ value, className }: { value: string; className: string }) {
  const conUnidad = partirUnidad(value);
  const cantidad = conUnidad?.cantidad ?? value;
  const partes = partirEntero(cantidad);
  const contada = useCuentaHasta(partes?.numero ?? 0);
  // «TypeScript» o «Sin datos» no son cifras: la monoespaciada es para datos,
  // así que el valor de texto se marca y `globals.css` lo devuelve a la sans.
  const esTexto = !/\d/.test(cantidad);
  return (
    <p className={className} data-texto={esTexto ? '' : undefined}>
      {partes ? `${Math.round(contada)}${partes.sufijo}` : cantidad}
      {conUnidad && (
        <>
          {' '}
          <span data-unidad className="font-sans text-sm font-medium tracking-normal text-text-muted">
            {conUnidad.unidad}
          </span>
        </>
      )}
    </p>
  );
}

/** Cifra del rótulo del sparkline: entera si lo es, con un decimal si no. */
function cifra(n: number): string {
  return Number.isInteger(n) ? entero(n) : decimal(n);
}

function Sparkline({ data }: { data: number[] }) {
  const uid = useId();
  if (data.length < 2) return null;

  const width = 96;
  const height = 32;
  const padding = 4;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const coords = data.map((value, index) => ({
    x: (index / (data.length - 1)) * (width - padding),
    y: height - padding - ((value - min) / range) * (height - padding * 2),
  }));
  const points = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const ultimo = coords[coords.length - 1];
  const areaPoints = `0,${height} ${points} ${ultimo.x.toFixed(1)},${height}`;
  const gradientId = idSvg(uid, 'area');

  // La serie es datos, no estado: usa el color de serie fijo, nunca el tono del KPI.
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-8 w-24 shrink-0 overflow-visible"
      role="img"
      aria-label={`Tendencia: de ${cifra(data[0])} a ${cifra(data[data.length - 1])} en ${data.length} puntos`}
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.22" />
          <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      <polyline
        points={points}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={ultimo.x} cy={ultimo.y} r={4} fill="var(--chart-1)" opacity={0.25} />
      <circle cx={ultimo.x} cy={ultimo.y} r={2} fill="var(--chart-1)" />
    </svg>
  );
}

export default function StatCard({
  title,
  value,
  icon,
  trend,
  color = 'primary',
  description,
  sparkline,
  size = 'default',
  className = '',
}: StatCardProps) {
  const toneLine = TONE_LINE[color];
  const trendData: StatTrend | undefined =
    typeof trend === 'string' ? { value: trend, direction: 'neutral' } : trend;
  return (
    <article
      className={`relative flex flex-col rounded-card border border-admin-line bg-card-bg p-4 shadow-e3 ${className}`}
    >
      {toneLine && <div aria-hidden="true" className={`absolute inset-x-0 top-0 h-px ${toneLine}`} />}

      <p className="flex min-w-0 items-start gap-1.5 text-xs font-medium leading-snug text-text-muted">
        {icon && <span className="mt-px shrink-0 [&>svg]:h-4 [&>svg]:w-4">{icon}</span>}
        <span className="min-w-0">{title}</span>
      </p>

      <div className="mt-3 flex flex-wrap items-end justify-between gap-x-3 gap-y-2">
        {/* Cifra en la monoespaciada de datos; tabular-nums evita el baile de
            dígitos cuando el dato cambia. */}
        <Cifra
          value={value}
          className={`${size === 'featured' ? 'text-metric' : 'text-metric-sm'} tabular-nums text-admin-ink`}
        />
        {sparkline && <Sparkline data={sparkline} />}
      </div>

      {/* La variación va con su comparación, como en un tablero de mercado:
          precio arriba, cambio debajo. Junto al título le robaba el ancho en
          las dos columnas del móvil y lo partía palabra a palabra. */}
      {(trendData || description) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1.5">
          {trendData && (
            <ChipVariacion
              className="shrink-0"
              direccion={DIRECCION[trendData.direction ?? 'neutral']}
              texto={trendData.value}
              etiqueta={trendData.label}
            />
          )}
          {description && (
            <p className="min-w-0 text-xs leading-relaxed text-text-muted">{description}</p>
          )}
        </div>
      )}
    </article>
  );
}
