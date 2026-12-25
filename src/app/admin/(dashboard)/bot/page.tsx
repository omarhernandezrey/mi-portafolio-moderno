import { Bot, Filter, Inbox } from 'lucide-react';
import { AdminButton, EmptyState, ErrorState, FilterBar, PageHeader, Pagination, Select } from '@/components/admin/ui';
import BandejaEnVivo from '@/components/admin/bot/BandejaEnVivo';
import IndicadoresBot from '@/components/admin/bot/IndicadoresBot';
import InterruptorBot from '@/components/admin/bot/InterruptorBot';
import TablaConversaciones from '@/components/admin/bot/TablaConversaciones';
import { NOMBRE_ESTADO, nombreTemperatura } from '@/components/admin/bot/etiquetas';
import { serverEnv } from '@/config/env';
import { getAdminRole, nivelAalActual } from '@/lib/admin/auth';
import { recibeEventosEnVivo } from '@/lib/admin/mfa';
import { parsePage } from '@/lib/admin/query';
import { cargarKpis, listarConversaciones, type Kpis, type ListaConversaciones } from '@/lib/bot/admin';
import { leerInterruptor } from '@/lib/bot/ajustes';
import { ESTADOS_CONVERSACION, TEMPERATURAS } from '@/lib/bot/estado';
import { supabaseServer } from '@/lib/supabaseServer';

export const dynamic = 'force-dynamic';

const POR_PAGINA = 25;
const BASE = '/admin/bot';

type Filtros = { estado?: string; temperatura?: string };

async function cargar(filtros: Filtros, pagina: number) {
  const [lista, kpis, encendido] = await Promise.allSettled([
    listarConversaciones(supabaseServer, { ...filtros, pagina, porPagina: POR_PAGINA }),
    cargarKpis(supabaseServer, new Date()),
    leerInterruptor(supabaseServer),
  ]);
  if (lista.status === 'rejected') console.error('[bot] bandeja: no se pudo cargar la lista');
  if (kpis.status === 'rejected') console.error('[bot] bandeja: no se pudieron cargar los indicadores');
  return {
    lista: lista.status === 'fulfilled' ? lista.value : null,
    kpis: kpis.status === 'fulfilled' ? kpis.value : null,
    encendido: encendido.status === 'fulfilled' ? encendido.value : false,
  };
}

export default async function BandejaBotPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; temperatura?: string; page?: string }>;
}) {
  const params = await searchParams;
  const filtros: Filtros = {
    estado: (ESTADOS_CONVERSACION as readonly string[]).includes(params.estado ?? '') ? params.estado : undefined,
    temperatura: (TEMPERATURAS as readonly string[]).includes(params.temperatura ?? '') ? params.temperatura : undefined,
  };
  const pagina = parsePage(params.page);
  const [{ lista, kpis, encendido }, rol, aal] = await Promise.all([
    cargar(filtros, pagina),
    getAdminRole(),
    nivelAalActual(),
  ]);
  const hayFiltros = Boolean(filtros.estado || filtros.temperatura);

  return (
    <div className="space-y-4 lg:space-y-5">
      <PageHeader
        title="Bot de ventas"
        description={
          lista && lista.noLeidas > 0
            ? `${lista.noLeidas} ${lista.noLeidas === 1 ? 'conversación sin leer' : 'conversaciones sin leer'}.`
            : 'Conversaciones del bot de ventas.'
        }
        actions={<BandejaEnVivo enVivo={recibeEventosEnVivo(rol, aal)} />}
      />

      <InterruptorBot
        encendido={encendido}
        entornoEncendido={serverEnv.BOT_VENTAS_ENABLED}
        puedeCambiar={rol === 'owner'}
      />

      <Resumen kpis={kpis} />

      <FilterBar label="Filtrar conversaciones" method="GET" action={BASE}>
        <Select
          label="Filtrar por estado"
          hideLabel
          name="estado"
          defaultValue={filtros.estado ?? ''}
          options={[
            { value: '', label: 'Todas' },
            ...ESTADOS_CONVERSACION.map((e) => ({ value: e, label: NOMBRE_ESTADO[e] })),
          ]}
          containerClassName="sm:w-52"
        />
        <Select
          label="Filtrar por temperatura"
          hideLabel
          name="temperatura"
          defaultValue={filtros.temperatura ?? ''}
          options={[
            { value: '', label: 'Toda temperatura' },
            ...TEMPERATURAS.map((t) => ({ value: t, label: nombreTemperatura(t) })),
          ]}
          containerClassName="sm:w-52"
        />
        <AdminButton type="submit" icon={<Filter size={18} aria-hidden="true" className="shrink-0" />}>
          Filtrar
        </AdminButton>
      </FilterBar>

      <Lista lista={lista} hayFiltros={hayFiltros} pagina={pagina} filtros={filtros} />
    </div>
  );
}

function Resumen({ kpis }: { kpis: Kpis | null }) {
  if (!kpis) return <ErrorState description="No se pudieron cargar los indicadores. Intente de nuevo en unos segundos." />;
  return <IndicadoresBot kpis={kpis} />;
}

function Lista({
  lista,
  hayFiltros,
  pagina,
  filtros,
}: {
  lista: ListaConversaciones | null;
  hayFiltros: boolean;
  pagina: number;
  filtros: Filtros;
}) {
  if (!lista) {
    return <ErrorState description="No se pudieron cargar las conversaciones. Intente de nuevo en unos segundos." />;
  }
  if (lista.filas.length === 0) {
    return hayFiltros ? (
      <EmptyState
        icon={<Inbox size={20} />}
        title="Sin conversaciones con esos filtros"
        description="Quite un filtro para ver más."
      />
    ) : (
      <EmptyState
        icon={<Bot size={20} />}
        title="Aún no hay conversaciones"
        description="Cuando un visitante escriba al bot, la conversación aparece aquí sin recargar."
      />
    );
  }
  const totalPaginas = Math.max(1, Math.ceil(lista.total / POR_PAGINA));
  return (
    <TablaConversaciones
      filas={lista.filas}
      footer={
        totalPaginas > 1 ? (
          <Pagination
            page={pagina}
            totalPages={totalPaginas}
            total={lista.total}
            pageSize={POR_PAGINA}
            basePath={BASE}
            query={filtros}
          />
        ) : undefined
      }
    />
  );
}
