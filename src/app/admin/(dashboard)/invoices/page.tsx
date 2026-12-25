import React from 'react';
import { supabaseServer } from '@/lib/supabaseServer';
import { serverEnv } from '@/config/env';
import {
  FileText,
  Download,
  Calendar,
  Plus,
  DollarSign,
  Clock,
  CheckCircle2,
} from 'lucide-react';
import { PageHeader, StatusBadge, EmptyState, ErrorState, StatCard } from '@/components/admin/ui';
import { AdminButtonLink } from '@/components/admin/ui/AdminButton';
import AdminCard from '@/components/admin/ui/AdminCard';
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

  return (
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        overline="Finanzas"
        title="Facturación"
        description="Qué se ha facturado, qué sigue sin cobrar y el PDF de cada factura."
        actions={
          <AdminButtonLink
            href="/admin/invoices/new"
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
          >
            Nueva factura
          </AdminButtonLink>
        }
      />

      {cargaFallida ? (
        <ErrorState description="No se pudieron cargar las facturas. Intenta de nuevo en unos segundos." />
      ) : (
        <>
      <section
        aria-label="Resumen de facturación"
        className="grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        <StatCard
          title="Total facturado"
          value={totalBilled}
          icon={<DollarSign size={19} />}
          color="primary"
          description="Facturas vigentes emitidas"
        />
        <StatCard
          title="Pendiente"
          value={pending}
          icon={<Clock size={19} />}
          color="warning"
          description="Enviadas sin cobrar"
        />
        <StatCard
          title="Cobrado"
          value={collected}
          icon={<CheckCircle2 size={19} />}
          color="success"
          description="Pagos confirmados"
        />
        <StatCard
          title="Emitidas"
          value={invoices.length.toString()}
          icon={<FileText size={19} />}
          color="info"
          description="Documentos registrados"
        />
      </section>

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

      <div className="space-y-3 lg:hidden">
        {invoices.length > 0 ? (
          invoices.map((invoice) => (
            <article
              key={invoice.id}
              className="rounded-2xl border border-admin-line bg-card-bg p-4 shadow-e3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-admin-ink">
                    {invoice.number}
                  </p>
                  <p className="font-mono-label text-4xs text-text-muted/50">
                    ID: {invoice.id.substring(0, 8)}
                  </p>
                </div>
                <StatusBadge status={invoice.status} size="sm" />
              </div>

              <div className="mt-3 rounded-xl border border-admin-line bg-admin-raised/40 p-3">
                <p className="text-xs font-bold text-admin-ink">
                  {invoice.lead?.name || 'Sin cliente'}
                </p>
                {invoice.lead?.company && (
                  <p className="text-3xs text-text-muted/60">
                    {invoice.lead.company}
                  </p>
                )}
              </div>

              <div className="mt-3 flex items-center justify-between gap-3">
                <span className="flex items-center gap-1.5 font-mono-label text-4xs text-text-muted/50">
                  <Calendar size={10} />
                  Vence {formatDate(invoice.due_date)}
                </span>
                <span className="text-sm font-black text-admin-success">
                  {formatMoney(invoice.total, invoice.currency)}
                </span>
              </div>

              {invoice.pdf_url && (
                <a
                  href={`${serverEnv.SUPABASE_URL}/storage/v1/object/public/invoices/${invoice.pdf_url}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2.5 text-2xs font-bold text-primary transition-colors hover:bg-primary/15"
                >
                  <Download size={14} />
                  Descargar PDF
                </a>
              )}
            </article>
          ))
        ) : (
          <EmptyState
            icon={<FileText size={24} />}
            title="Sin facturas"
            description="No hay facturas generadas todavía."
          />
        )}
      </div>

      <div className="hidden overflow-hidden rounded-2xl border border-admin-line bg-card-bg shadow-e3 lg:block">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-admin-line bg-white/[0.02]">
                <th className="px-5 py-3 font-mono-label text-4xs text-text-muted/60">
                  Nro. factura
                </th>
                <th className="px-5 py-3 font-mono-label text-4xs text-text-muted/60">
                  Cliente
                </th>
                <th className="px-5 py-3 font-mono-label text-4xs text-text-muted/60">
                  Vencimiento
                </th>
                <th className="px-5 py-3 font-mono-label text-4xs text-text-muted/60">
                  Total
                </th>
                <th className="px-5 py-3 font-mono-label text-4xs text-text-muted/60">
                  Estado
                </th>
                <th className="px-5 py-3 text-right font-mono-label text-4xs text-text-muted/60">
                  PDF
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-admin-line">
              {invoices.length > 0 ? (
                invoices.map((invoice) => (
                  <tr
                    key={invoice.id}
                    className="group transition-colors hover:bg-white/[0.03]"
                  >
                    <td className="px-5 py-4">
                      <p className="text-sm font-bold text-admin-ink transition-colors group-hover:text-primary">
                        {invoice.number}
                      </p>
                      <p className="font-mono-label text-4xs text-text-muted/50">
                        ID: {invoice.id.substring(0, 8)}
                      </p>
                    </td>
                    <td className="px-5 py-4">
                      <p className="text-xs font-semibold text-admin-ink">
                        {invoice.lead?.name || 'Sin cliente'}
                      </p>
                      <p className="text-3xs text-text-muted/60">
                        {invoice.lead?.company || '—'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4">
                      <span className="flex items-center gap-1.5 text-3xs font-medium text-text-muted">
                        <Calendar size={10} />
                        {formatDate(invoice.due_date)}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-4 text-sm font-black text-admin-success">
                      {formatMoney(invoice.total, invoice.currency)}
                    </td>
                    <td className="px-5 py-4">
                      <StatusBadge status={invoice.status} size="sm" />
                    </td>
                    <td className="px-5 py-4 text-right">
                      {invoice.pdf_url ? (
                        <a
                          href={`${serverEnv.SUPABASE_URL}/storage/v1/object/public/invoices/${invoice.pdf_url}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Descargar factura ${invoice.number}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary transition-colors hover:bg-primary/15"
                        >
                          <Download size={14} />
                        </a>
                      ) : (
                        <span className="text-3xs text-text-muted/30">—</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={6} className="px-5 py-10">
                    <EmptyState
                      icon={<FileText size={24} />}
                      title="Sin facturas"
                      description="No hay facturas generadas todavía."
                      className="border-0 bg-transparent"
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
