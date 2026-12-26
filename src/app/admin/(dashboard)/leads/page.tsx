import { supabaseServer } from '@/lib/supabaseServer';
import { Search, Filter, Plus } from 'lucide-react';
import {
  AdminButton,
  AdminButtonLink,
  EmptyState,
  ErrorState,
  FilterBar,
  Input,
  PageHeader,
  Pagination,
  Select,
} from '@/components/admin/ui';
import ExportLeadsButton from '@/components/admin/ExportLeadsButton';
import TablaLeads, { type FilaLead } from '@/components/admin/leads/TablaLeads';
import {
  DEFAULT_PAGE_SIZE,
  LEAD_STATUS_OPTIONS,
  type Lead,
  type PaginatedResult,
  isLeadStatus,
} from '@/lib/admin/types';
import { pageRange, parsePage, sanitizeSearchTerm } from '@/lib/admin/query';
import { getAdminRole } from '@/lib/admin/auth';
import { hasMinRole, type AdminRole } from '@/lib/admin/roles';
import { filtroLeadsVisibles } from '@/lib/admin/leadsVisibles';
import { etiquetaOrigenLead } from '@/lib/admin/origenLead';

export const dynamic = 'force-dynamic';

async function getLeads(
  role: AdminRole,
  search?: string,
  status?: string,
  page = 1,
  pageSize = DEFAULT_PAGE_SIZE
): Promise<PaginatedResult<Lead> & { error: boolean }> {
  const { from, to } = pageRange(page, pageSize);
  const safeSearch = search ? sanitizeSearchTerm(search) : '';

  let query = supabaseServer
    .from('leads')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to);

  if (safeSearch) {
    query = query.or(
      `name.ilike.%${safeSearch}%,email.ilike.%${safeSearch}%,company.ilike.%${safeSearch}%`
    );
  }

  // Un segundo .or() se combina con AND con el de la búsqueda; el total sale ya filtrado.
  const filtroRol = filtroLeadsVisibles(role);
  if (filtroRol) query = query.or(filtroRol);

  if (status && isLeadStatus(status)) {
    query = query.eq('status', status);
  }

  const { data, error, count } = await query;

  if (error) console.error('Error fetching leads:', error);

  const total = count ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    data: (data || []) as Lead[],
    total,
    page,
    pageSize,
    totalPages,
    error: Boolean(error),
  };
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString('es-CO', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

export default async function AdminLeadsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; page?: string }>;
}) {
  const params = await searchParams;
  const search = params.q || '';
  const statusFilter = params.status || '';
  const page = parsePage(params.page);
  // El rol va antes de consultar y falla cerrado: sin rol se trata como viewer.
  const role = (await getAdminRole()) ?? 'viewer';
  const result = await getLeads(role, search, statusFilter, page);
  const { data: leads, total, totalPages, pageSize, error: cargaFallida } = result;
  const canWrite = hasMinRole(role, 'assistant');

  const queryPreserved = {
    q: search || undefined,
    status: statusFilter || undefined,
  };

  const filas: FilaLead[] = leads.map((lead) => ({
    id: lead.id,
    name: lead.name ?? null,
    email: lead.email ?? null,
    company: lead.company ?? null,
    type: lead.type ?? null,
    service: lead.service_requested ?? null,
    budget: lead.budget ?? null,
    status: lead.status ?? null,
    fecha: formatDate(lead.created_at),
    origen: etiquetaOrigenLead(lead.source),
  }));

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Leads"
        description="Administración y seguimiento de oportunidades comerciales."
        actions={
          <>
            {!cargaFallida && <ExportLeadsButton leads={leads} />}
            {canWrite && (
              <AdminButtonLink
                href="/admin/leads/new"
                variant="primary"
                icon={<Plus size={18} aria-hidden="true" className="shrink-0" />}
              >
                Añadir lead
              </AdminButtonLink>
            )}
          </>
        }
      />

      <FilterBar label="Filtrar leads" method="GET" action="/admin/leads">
        <Input
          label="Buscar"
          hideLabel
          name="q"
          defaultValue={search}
          placeholder="Buscar por nombre, correo o empresa..."
          startAdornment={<Search size={16} className="shrink-0" />}
          containerClassName="sm:min-w-64 sm:flex-1"
        />
        <Select
          label="Filtrar por estado"
          hideLabel
          name="status"
          defaultValue={statusFilter}
          options={[{ value: '', label: 'Todos los estados' }, ...LEAD_STATUS_OPTIONS]}
          containerClassName="sm:w-52"
        />
        <AdminButton type="submit" icon={<Filter size={18} aria-hidden="true" className="shrink-0" />}>
          Filtrar
        </AdminButton>
      </FilterBar>

      {cargaFallida ? (
        <ErrorState description="No se pudieron cargar los leads. Intenta de nuevo en unos segundos." />
      ) : filas.length === 0 ? (
        <EmptyState
          icon={<Search size={20} />}
          title="Sin resultados"
          description="No se encontraron oportunidades con esos filtros."
        />
      ) : (
        <TablaLeads
          filas={filas}
          footer={
            <Pagination
              page={page}
              totalPages={totalPages}
              total={total}
              pageSize={pageSize}
              basePath="/admin/leads"
              query={queryPreserved}
            />
          }
        />
      )}
    </div>
  );
}
