"use client";

import React, { useCallback, useEffect, useState } from 'react';
import {
  DollarSign,
  Clock,
  User,
  RefreshCw,
  AlertCircle,
} from 'lucide-react';
import {
  AdminButton,
  DataTable,
  EmptyState,
  KpiStrip,
  PageHeader,
  StatCard,
  type Column,
} from '@/components/admin/ui';
import { adminFetch } from '@/lib/admin/client-fetch';
import { parseBudget, type BudgetCurrency } from '@/lib/budget';

interface ReportRow {
  id: string;
  name: string;
  company: string;
  budget: string;
  total_seconds: number;
}

function formatHours(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

function formatMoney(value: number, currency: BudgetCurrency) {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

export default function TimeReportPage() {
  const [report, setReport] = useState<ReportRow[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchReport = useCallback(async () => {
    setIsLoading(true);
    setError('');

    try {
      const data = await adminFetch<ReportRow[]>('/api/admin/timer/report');
      setReport(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar el reporte de horas.'
      );
      setReport([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchReport();
  }, [fetchReport]);

  const totalSeconds = report.reduce(
    (sum, row) => sum + (row.total_seconds || 0),
    0
  );
  const budgetTotals = report.reduce<Record<string, number>>((acc, row) => {
    const { amount, currency } = parseBudget(row.budget);
    if (amount <= 0) return acc;
    const key = currency ?? 'USD';
    acc[key] = (acc[key] || 0) + amount;
    return acc;
  }, {});
  const budgetEntries = Object.entries(budgetTotals);
  const singleCurrency =
    budgetEntries.length === 1
      ? (budgetEntries[0][0] as BudgetCurrency)
      : null;
  const totalBudgetLabel =
    budgetEntries.length > 0
      ? budgetEntries
          .map(([currency, total]) =>
            formatMoney(total, currency as BudgetCurrency)
          )
          .join(' · ')
      : '—';
  const averagePerHour =
    singleCurrency && totalSeconds > 0
      ? budgetTotals[singleCurrency] / (totalSeconds / 3600)
      : null;

  const columns: readonly Column<ReportRow>[] = [
    {
      id: 'cliente',
      header: 'Cliente / Proyecto',
      mobile: 'primary',
      cell: (row) => <span className="font-semibold text-admin-ink">{row.name}</span>,
    },
    {
      id: 'empresa',
      header: 'Empresa',
      mobile: 'meta',
      cell: (row) => <span className="text-text-muted">{row.company || '—'}</span>,
    },
    {
      id: 'horas',
      header: 'Horas totales',
      align: 'right',
      cell: (row) => <span className="admin-num">{formatHours(row.total_seconds)}</span>,
    },
    {
      id: 'budget',
      header: 'Ingreso (budget)',
      align: 'right',
      cell: (row) => <span className="admin-num">{row.budget || 'N/A'}</span>,
    },
    {
      id: 'ratio',
      header: 'Ratio $/hora',
      align: 'right',
      cell: (row) => {
        const parsedBudget = parseBudget(row.budget);
        const ratio =
          row.total_seconds > 0 && parsedBudget.amount > 0
            ? parsedBudget.amount / (row.total_seconds / 3600)
            : null;
        if (ratio === null) return <span className="admin-num text-text-muted">—</span>;
        const bajo = averagePerHour !== null && ratio < averagePerHour * 0.5;
        return (
          <span className="inline-flex flex-wrap items-baseline justify-end gap-x-2">
            {bajo && (
              <span className="text-2xs font-semibold uppercase tracking-[0.06em] text-admin-danger">
                Bajo el promedio
              </span>
            )}
            <span className={`admin-num ${bajo ? 'text-admin-danger' : 'text-admin-ink'}`}>
              {formatMoney(ratio, parsedBudget.currency ?? 'USD')}
              <span className="text-2xs font-normal text-text-muted">/h</span>
            </span>
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Reporte de rentabilidad"
        description="Horas registradas y retorno por proyecto."
        actions={
          <AdminButton
            onClick={fetchReport}
            disabled={isLoading}
            icon={<RefreshCw size={18} className={`shrink-0 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Actualizar
          </AdminButton>
        }
      />

      <KpiStrip label="Resumen de rentabilidad" columns={3}>
        <StatCard
          title="Horas totales"
          value={formatHours(totalSeconds)}
          icon={<Clock size={16} />}
          description="Tiempo registrado en proyectos"
        />
        <StatCard
          title="Proyectos"
          value={report.length.toString()}
          icon={<User size={16} />}
          description="Clientes con tiempo registrado"
        />
        <StatCard
          className="col-span-2 lg:col-span-1"
          title="Promedio/hora"
          value={
            report.length === 0 || budgetEntries.length === 0
              ? '—'
              : averagePerHour === null
                ? totalBudgetLabel
                : formatMoney(averagePerHour, singleCurrency as BudgetCurrency)
          }
          icon={<DollarSign size={16} />}
          description={
            budgetEntries.length === 0
              ? 'Sin presupuestos registrados'
              : singleCurrency
                ? 'Ingreso medio por hora'
                : 'Totales por moneda (no comparables)'
          }
        />
      </KpiStrip>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-field border border-admin-danger/30 bg-admin-danger/10 p-3.5 text-xs font-medium text-admin-danger"
        >
          <AlertCircle size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span className="min-w-0 break-words">{error}</span>
        </div>
      )}

      <DataTable
        caption="Horas e ingreso por cliente"
        columns={columns}
        rows={report}
        rowKey={(row) => row.id}
        loading={isLoading}
        empty={
          <EmptyState
            icon={<Clock size={24} />}
            title="Sin registros"
            description="No hay registros de tiempo todavía."
          />
        }
      />
    </div>
  );
}
