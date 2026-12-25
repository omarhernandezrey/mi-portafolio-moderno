import Link from 'next/link';
import { Bot, Inbox } from 'lucide-react';
import { EmptyState, ErrorState, PageHeader, Pagination } from '@/components/admin/ui';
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

function enlaceFiltro(actual: Filtros, cambio: Filtros): string {
  const q = new URLSearchParams();
  const siguiente = { ...actual, ...cambio };
  if (siguiente.estado) q.set('estado', siguiente.estado);
  if (siguiente.temperatura) q.set('temperatura', siguiente.temperatura);
  const s = q.toString();
  return s ? `${BASE}?${s}` : BASE;
}

function Chip({ href, activo, children }: { href: string; activo: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      aria-current={activo ? 'page' : undefined}
      className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-4 text-xs font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
        activo
          ? 'border-primary bg-primary text-background'
          : 'border-admin-line text-text-muted hover:border-primary/30 hover:text-admin-ink'
      }`}
    >
      {children}
    </Link>
  );
}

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
    <div className="space-y-5 lg:space-y-6">
      <PageHeader
        title="Bot de ventas"
        description={
          lista && lista.noLeidas > 0
            ? `${lista.noLeidas} ${lista.noLeidas === 1 ? 'conversación sin leer' : 'conversaciones sin leer'}.`
            : 'Conversaciones del bot, en vivo.'
        }
        actions={<BandejaEnVivo enVivo={recibeEventosEnVivo(rol, aal)} />}
      />

      <InterruptorBot
        encendido={encendido}
        entornoEncendido={serverEnv.BOT_VENTAS_ENABLED}
        puedeCambiar={rol === 'owner'}
      />

      <Resumen kpis={kpis} />

      <section aria-labelledby="titulo-conversaciones" className="space-y-3">
        <h2 id="titulo-conversaciones" className="text-base font-bold text-admin-ink">
          Conversaciones
        </h2>

        <nav aria-label="Filtrar por estado" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip href={enlaceFiltro(filtros, { estado: undefined })} activo={!filtros.estado}>
            Todas
          </Chip>
          {ESTADOS_CONVERSACION.map((e) => (
            <Chip key={e} href={enlaceFiltro(filtros, { estado: e })} activo={filtros.estado === e}>
              {NOMBRE_ESTADO[e]}
            </Chip>
          ))}
        </nav>
        <nav aria-label="Filtrar por temperatura" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Chip href={enlaceFiltro(filtros, { temperatura: undefined })} activo={!filtros.temperatura}>
            Toda temperatura
          </Chip>
          {TEMPERATURAS.map((t) => (
            <Chip key={t} href={enlaceFiltro(filtros, { temperatura: t })} activo={filtros.temperatura === t}>
              {nombreTemperatura(t)}
            </Chip>
          ))}
        </nav>

        <Lista lista={lista} hayFiltros={hayFiltros} pagina={pagina} filtros={filtros} />
      </section>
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
        icon={<Inbox size={24} />}
        title="Sin conversaciones con esos filtros"
        description="Quite un filtro para ver más."
      />
    ) : (
      <EmptyState
        icon={<Bot size={24} />}
        title="Aún no hay conversaciones"
        description="Cuando un visitante escriba al bot, la conversación aparece aquí sin recargar."
      />
    );
  }
  const totalPaginas = Math.max(1, Math.ceil(lista.total / POR_PAGINA));
  return (
    <div className="space-y-3">
      <TablaConversaciones filas={lista.filas} />
      {totalPaginas > 1 && (
        <div className="overflow-hidden rounded-card border border-admin-line bg-card-bg">
          <Pagination
            page={pagina}
            totalPages={totalPaginas}
            total={lista.total}
            pageSize={POR_PAGINA}
            basePath={BASE}
            query={filtros}
          />
        </div>
      )}
    </div>
  );
}
