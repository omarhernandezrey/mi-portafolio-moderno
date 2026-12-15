'use client';

import React, { useId } from 'react';
import { ChipVariacion } from '@/components/admin/metrics/trading/ChipVariacion';
import { GlowFilter } from '@/components/admin/metrics/trading/GlowFilter';
import { useCuentaHasta } from '@/components/admin/metrics/trading/useCuentaHasta';
import { idSvg } from '@/components/admin/metrics/trading/formato';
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
  /** Marca de «EN VIVO» con punto pulsante; solo para el KPI principal de la vista. */
  enVivo?: boolean;
  className?: string;
}

// T-27: sin la caja de icono ni el halo de esquina (ambos eran decoración,
// no información — el craft-floor los marca como costume). `line` es la
// única seña de tono que queda: un filo de 1px, nunca un bloque de color.
// `neutral` es el tono de los KPI que no narran un estado — el color queda
// reservado al chip de variación, que decide por su propia dirección.
const TONE_CLASSES: Record<StatTone, { line: string; text: string }> = {
  primary: { line: 'via-primary/50', text: 'text-primary' },
  accent: { line: 'via-accent/50', text: 'text-accent' },
  success: { line: 'via-admin-success/50', text: 'text-admin-success' },
  warning: { line: 'via-admin-warning/50', text: 'text-admin-warning' },
  danger: { line: 'via-admin-danger/50', text: 'text-admin-danger' },
  info: { line: 'via-admin-info/50', text: 'text-admin-info' },
  neutral: { line: 'via-admin-line', text: 'text-text-muted' },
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

function Cifra({ value, className }: { value: string; className: string }) {
  const partes = partirEntero(value);
  const contada = useCuentaHasta(partes?.numero ?? 0);
  return (
    <p className={className}>
      {partes ? `${Math.round(contada)}${partes.sufijo}` : value}
    </p>
  );
}

function Sparkline({ data }: { data: number[] }) {
  const uid = useId();
  if (data.length < 2) return null;

  const width = 112;
  const height = 36;
  const padding = 4;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const range = max - min || 1;
  const coords = data.map((value, index) => ({
    x: (index / (data.length - 1)) * width,
    y: height - padding - ((value - min) / range) * (height - padding * 2),
  }));
  const points = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const areaPoints = `0,${height} ${points} ${width},${height}`;
  const ultimo = coords[coords.length - 1];
  const gradientId = idSvg(uid, 'area');
  const glowId = idSvg(uid, 'brillo');

  // La serie es datos, no estado: usa el color de serie fijo, nunca el tono del KPI.
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-9 w-28 shrink-0 overflow-visible"
      role="img"
      aria-label="Tendencia del indicador"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.3" />
          <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
        </linearGradient>
        <GlowFilter id={glowId} ancho={width} alto={height} radio={1.6} />
      </defs>
      <polygon points={areaPoints} fill={`url(#${gradientId})`} />
      <polyline
        points={points}
        fill="none"
        stroke="var(--chart-1)"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
        filter={`url(#${glowId})`}
      />
      <circle className="tr-halo" cx={ultimo.x} cy={ultimo.y} r={4.5} fill="var(--chart-1)" opacity={0.3} />
      <circle cx={ultimo.x} cy={ultimo.y} r={2.2} fill="var(--chart-1)" />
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
  enVivo = false,
  className = '',
}: StatCardProps) {
  const tone = TONE_CLASSES[color];
  const trendData: StatTrend | undefined =
    typeof trend === 'string' ? { value: trend, direction: 'neutral' } : trend;
  return (
    <article className={`relative overflow-hidden rounded-card border border-admin-line bg-card-bg p-5 shadow-e3 ${className}`}>
      <div
        className={`absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${tone.line}`}
      />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          {icon && <span className="shrink-0 text-text-muted/50">{icon}</span>}
          <p className="min-w-0 font-mono-label text-3xs leading-tight text-text-muted/70">
            {title}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {enVivo && (
            <span className="inline-flex items-center gap-1.5 font-mono-label text-3xs text-text-muted">
              <span aria-hidden="true" className="relative flex h-2 w-2">
                <span className="tr-halo absolute inset-0 rounded-full bg-[var(--chart-1)] opacity-40" />
                <span className="relative h-2 w-2 rounded-full bg-[var(--chart-1)]" />
              </span>
              En vivo
            </span>
          )}
          {trendData && (
            <ChipVariacion
              direccion={DIRECCION[trendData.direction ?? 'neutral']}
              texto={trendData.value}
              etiqueta={trendData.label}
            />
          )}
        </div>
      </div>

      <div className="relative mt-5 flex items-end justify-between gap-4">
        {/* La voz Metric del sistema (DESIGN.md): fluida, 700, tracking propio.
            tabular-nums evita el baile de dígitos cuando el dato cambia. */}
        <Cifra
          value={value}
          className={`${size === 'featured' ? 'text-metric' : 'text-metric-sm'} tabular-nums text-admin-ink`}
        />
        {sparkline && <Sparkline data={sparkline} />}
      </div>

      {description && (
        <p className="relative mt-2 text-xs font-medium leading-relaxed text-text-muted">
          {description}
        </p>
      )}
    </article>
  );
}
