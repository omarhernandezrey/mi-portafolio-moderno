import React from 'react';
import { supabaseServer } from '@/lib/supabaseServer';
import { Clock, Filter, Plus, Ticket, User } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  ErrorState,
  FilterBar,
  KpiStrip,
  PageHeader,
  Pagination,
  Select,
  StatCard,
} from '@/components/admin/ui';
import TablaTickets, { type FilaTicket } from '@/components/admin/tickets/TablaTickets';
import {
  DEFAULT_PAGE_SIZE,
  TICKET_STATUS_OPTIONS,
  type PaginatedResult,
  type Ticket as TicketRow,
  isTicketStatus,
} from '@/lib/admin/types';
import { pageRange, parsePage } from '@/lib/admin/query';
import { getAdminRole } from '@/lib/admin/auth';
import { hasMinRole } from '@/lib/admin/roles';

export const dynamic = 'force-dynamic';

/**
 * T-31: antes traía TODA la historia de tickets sin tope (`order()` sin
 * `range`/`limit`) y los 4 contadores de arriba se calculaban filtrando
 * ese array completo en el cliente — página y conteos repetían el mismo
 * trabajo. Ahora: lista paginada con filtro por estado + 4 `count`
 * baratos (`count: 'exact', head: true`, sin traer filas) para los
 * contadores, que así reflejan el total real sin importar la página.
 */
async function getTickets(
  status?: string,
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE
): Promise<PaginatedResult<TicketRow> & { error: boolean }> {
  const { from, to } = pageRange(page, pageSize);

  let query = supabaseServer
    .from('tickets')
    .select('*, lead:leads(name, company)', { count: 'exact' })
    .order('updated_at', { ascending: false })
    .range(from, to);

  if (status && isTicketStatus(status)) {
    query = query.eq('status', status);
  }

  const { data, error, count } = await query;
  if (error) console.error('Error fetching tickets:', error);

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return { data: (data || []) as TicketRow[], total, page, pageSize, totalPages, error: Boolean(error) };
}

async function getTicketCounts() {
  const [open, inProgress, waitingClient, closed] = await Promise.all(
    TICKET_STATUS_OPTIONS.map((option) =>
      supabaseServer.from('tickets').select('*', { count: 'exact', head: true }).eq('status', option.value)
    )
  );
  return {
    open: open.count ?? 0,
    in_progress: inProgress.count ?? 0,
    waiting_client: waitingClient.count ?? 0,
    closed: closed.count ?? 0,
  };
}

function isOverSLA(updatedAt: string, status: string) {
  if (status === 'closed') return false;
  const diffHours =
    (Date.now() - new Date(updatedAt).getTime()) / (1000 * 60 * 60);
  return diffHours > 24;
}

function formatDateTime(value: string) {
  return new Date(value).toLocaleString('es-CO', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'America/Bogota',
  });
}

export default async function AdminTicketsPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const statusFilter = params.status || '';
  const page = parsePage(params.page);
  const [{ data: tickets, total, totalPages, pageSize, error: cargaFallida }, counts] = await Promise.all([
    getTickets(statusFilter, page),
    getTicketCounts(),
  ]);
  const role = await getAdminRole();
  const canWrite = hasMinRole(role ?? 'viewer', 'assistant');

  const filas: FilaTicket[] = tickets.map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    actualizado: formatDateTime(t.updated_at),
    cliente: t.lead?.name ?? null,
    empresa: t.lead?.company ?? null,
    fueraDeSla: isOverSLA(t.updated_at, t.status),
  }));

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Tickets"
        description="Seguimiento de incidencias y soporte al cliente."
        actions={
          canWrite ? (
            <AdminButtonLink
              href="/admin/tickets/new"
              variant="primary"
              icon={<Plus size={18} className="shrink-0" />}
            >
              Nuevo ticket
            </AdminButtonLink>
          ) : undefined
        }
      />

      {cargaFallida ? (
        <ErrorState description="No se pudieron cargar los tickets. Intenta de nuevo en unos segundos." />
      ) : (
        <>
          <KpiStrip label="Resumen de tickets" columns={4}>
            <StatCard
              title="Abiertos"
              value={counts.open.toString()}
              icon={<Ticket />}
              color="info"
              description="Sin atender todavía"
            />
            <StatCard
              title="En proceso"
              value={counts.in_progress.toString()}
              icon={<Clock />}
              color="warning"
              description="Trabajo en curso"
            />
            <StatCard
              title="Esperando cliente"
              value={counts.waiting_client.toString()}
              icon={<User />}
              color="accent"
              description="Pendientes de respuesta"
            />
            <StatCard
              title="Cerrados"
              value={counts.closed.toString()}
              icon={<Ticket />}
              color="success"
              description="Resueltos"
            />
          </KpiStrip>

          <FilterBar label="Filtrar tickets" method="GET" action="/admin/tickets">
            <Select
              label="Filtrar por estado"
              hideLabel
              name="status"
              defaultValue={statusFilter}
              options={[{ value: '', label: 'Todos los estados' }, ...TICKET_STATUS_OPTIONS]}
              containerClassName="sm:w-52"
            />
            <AdminButton type="submit" icon={<Filter size={18} className="shrink-0" />}>
              Filtrar
            </AdminButton>
          </FilterBar>

          <TablaTickets
            filas={filas}
            footer={
              filas.length > 0 ? (
                <Pagination
                  page={page}
                  totalPages={totalPages}
                  total={total}
                  pageSize={pageSize}
                  basePath="/admin/tickets"
                  query={{ status: statusFilter || undefined }}
                />
              ) : undefined
            }
          />
        </>
      )}
    </div>
  );
}
