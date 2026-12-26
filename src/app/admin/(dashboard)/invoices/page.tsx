import React from 'react';
import { supabaseServer } from '@/lib/supabaseServer';
import { serverEnv } from '@/config/env';
import { FileText, Plus, DollarSign, Clock, CheckCircle2 } from 'lucide-react';
import {
  AdminButtonLink,
  AdminCard,
  ErrorState,
  KpiStrip,
  PageHeader,
  StatCard,
} from '@/components/admin/ui';
import TablaFacturas, { type FilaFactura } from '@/components/admin/invoices/TablaFacturas';
import { SerieTemporalChart } from '@/components/admin/metrics/SerieTemporalChart';
import { TOPE_DE_LECTURA, serieMensual } from '@/lib/metrics/agrupar';

export const dynamic = 'force-dynamic';

async function getInvoices() {
  const { data, error } = await supabaseServer
    .from('invoices')
    .select('*, lead:leads(name, company)')
    .order('created_at', { ascending: false });

  if (error) console.error('Error fetching invoices:', error);
  return { invoices: data || [], error: Boolean(error) };
}

function formatMoney(value: number | string | null, currency = 'USD') {
  const amount = Number(value) || 0;
  return `$${amount.toLocaleString('es-CO', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ${currency}`;
}

function formatDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

function totalsByCurrency(
  invoices: Array<{ total: number | string | null; currency: string | null }>
): Record<string, number> {
  return invoices.reduce<Record<string, number>>((acc, invoice) => {
    const currency = invoice.currency || 'USD';
    acc[currency] = (acc[currency] || 0) + (Number(invoice.total) || 0);
    return acc;
  }, {});
}

function formatTotals(totals: Record<string, number>): string {
  const entries = Object.entries(totals).filter(([, value]) => value > 0);
  return entries.length > 0
    ? entries.map(([currency, value]) => formatMoney(value, currency)).join(' · ')
    : formatMoney(0);
}

export default async function AdminInvoicesPage() {
  const { invoices, error: cargaFallida } = await getInvoices();
  const activeInvoices = invoices.filter(
    (invoice) => invoice.status !== 'cancelled'
  );
  const totalBilled = formatTotals(totalsByCurrency(activeInvoices));
  const pending = formatTotals(
    totalsByCurrency(invoices.filter((invoice) => invoice.status === 'sent'))
  );
  const collected = formatTotals(
    totalsByCurrency(invoices.filter((invoice) => invoice.status === 'paid'))
  );

  // Facturado por mes, una serie por moneda (no se suman monedas distintas).
  // Misma base que «Total facturado»: facturas vigentes, por fecha de emisión.
  const emitidas = activeInvoices.map((invoice) => ({
    fecha: (invoice.issue_date ?? invoice.created_at) as string | null,
    valor: Number(invoice.total) || 0,
    moneda: (invoice.currency || 'USD') as string,
  }));
  // La lectura va ordenada por `created_at` y la serie agrupa por emisión: si
  // llegó al tope de PostgREST, la factura que falta puede caer en cualquier
  // mes. Solo se grafica con la lectura completa.
  const lecturaCompleta = invoices.length < TOPE_DE_LECTURA;
  const seriesPorMoneda = !lecturaCompleta
    ? []
    : Array.from(new Set(emitidas.map((fila) => fila.moneda)))
        .sort()
        .map((moneda) => ({ moneda, data: serieMensual(emitidas.filter((fila) => fila.moneda === moneda), 12) }))
        .filter((serie) => serie.data.some((punto) => punto.valor > 0));

  const filas: FilaFactura[] = invoices.map((invoice) => ({
    id: invoice.id,
    numero: invoice.number,
    status: invoice.status,
    cliente: invoice.lead?.name ?? null,
    empresa: invoice.lead?.company ?? null,
    vencimiento: formatDate(invoice.due_date),
    total: formatMoney(invoice.total, invoice.currency),
    pdfHref: invoice.pdf_url
      ? `${serverEnv.SUPABASE_URL}/storage/v1/object/public/invoices/${invoice.pdf_url}`
      : null,
  }));

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Facturación"
        description="Qué se ha facturado, qué sigue sin cobrar y el PDF de cada factura."
        actions={
          <AdminButtonLink
            href="/admin/invoices/new"
            variant="primary"
            icon={<Plus size={18} className="shrink-0" />}
          >
            Nueva factura
          </AdminButtonLink>
        }
      />

      {cargaFallida ? (
        <ErrorState description="No se pudieron cargar las facturas. Intenta de nuevo en unos segundos." />
      ) : (
        <>
      <KpiStrip label="Resumen de facturación" columns={4}>
        <StatCard
          title="Total facturado"
          value={totalBilled}
          icon={<DollarSign />}
          color="primary"
          description="Facturas vigentes emitidas"
        />
        <StatCard
          title="Pendiente"
          value={pending}
          icon={<Clock />}
          color="warning"
          description="Enviadas sin cobrar"
        />
        <StatCard
          title="Cobrado"
          value={collected}
          icon={<CheckCircle2 />}
          color="success"
          description="Pagos confirmados"
        />
        <StatCard
          title="Emitidas"
          value={invoices.length.toString()}
          icon={<FileText />}
          color="info"
          description="Documentos registrados"
        />
      </KpiStrip>

      {seriesPorMoneda.length > 0 && (
        <div className={seriesPorMoneda.length > 1 ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : undefined}>
          {seriesPorMoneda.map(({ moneda, data }) => (
            <AdminCard key={moneda} padding="normal">
              <SerieTemporalChart
                nivel={2}
                titulo={`Facturado por mes, ${moneda}`}
                subtitulo="Facturas vigentes por fecha de emisión. El mes en curso sigue abierto."
                vistas={[{ clave: 'mes', etiqueta: 'Mes', granularidad: 'mes', data }]}
                formato={{ tipo: 'moneda', moneda }}
              />
            </AdminCard>
          ))}
        </div>
      )}

      <TablaFacturas filas={filas} />
      </>
      )}
    </div>
  );
}
