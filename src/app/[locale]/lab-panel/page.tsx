import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { clientEnv } from '@/config/env';
import { FolderKanban, Gauge, GraduationCap, LayoutGrid, Plus } from 'lucide-react';
import AdminClientWrapper from '@/components/admin/AdminClientWrapper';
import AdminFrame from '@/components/admin/AdminFrame';
import { AdminButton, AdminCard, PageHeader } from '@/components/admin/ui';
import { SerieTemporalChart } from '@/components/admin/metrics/SerieTemporalChart';
import { serieDiaria, serieMensual, serieSemanal } from '@/lib/metrics/agrupar';
import { AccesosPortafolio, TableroPortafolio } from '@/components/admin/portfolio/TableroPortafolio';
import { Muestrario } from './Muestrario';
import { FormaDetalle, FormaFormulario, FormaLista } from './Formas';
import { sumarCommits } from '@/lib/metrics/series';
import { componerAvisosPanel } from '@/lib/admin/avisosPanel';
import type { LenguajeAgregado, ResumenDePortafolio, SerieDiaria } from '@/lib/metrics/github-summary';

// Laboratorio SOLO de desarrollo: muestra las gráficas del panel con datos de
// PRUEBA para poder revisarlas sin sesión de administrador. En producción 404.
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { robots: { index: false, follow: false } };

function serieDePrueba(dias: number, hasta: string): SerieDiaria[] {
  const fin = new Date(`${hasta}T00:00:00Z`);
  return Array.from({ length: dias }, (_, i) => {
    const f = new Date(fin);
    f.setUTCDate(f.getUTCDate() - (dias - 1 - i));
    const semana = f.getUTCDay() === 0 || f.getUTCDay() === 6 ? 0.4 : 1;
    return { fecha: f.toISOString().slice(0, 10), commits: Math.round(((i * 37 + 11) % 9) * semana * (1 + i / dias)) };
  });
}

const LENGUAJES: LenguajeAgregado[] = [
  ['TypeScript', 52], ['JavaScript', 14], ['CSS', 9], ['Python', 8], ['HTML', 5], ['Shell', 4], ['PLpgSQL', 3], ['Go', 2], ['Rust', 2], ['Lua', 1],
].map(([lenguaje, p]) => ({ lenguaje: lenguaje as string, bytes: (p as number) * 10_000, porcentaje: p as number }));

const FORMAS = {
  lista: FormaLista,
  formulario: FormaFormulario,
  detalle: FormaDetalle,
} as const;

function esForma(valor: unknown): valor is keyof typeof FORMAS {
  return typeof valor === 'string' && Object.prototype.hasOwnProperty.call(FORMAS, valor);
}

// Avisos de PRUEBA para la campana del laboratorio: más de 8 pendientes para que se vea el recorte.
// Fechas fijas (nunca `Date.now()`) para que la página sea estable entre cargas.
const AVISOS_DE_PRUEBA = componerAvisosPanel({
  bot: {
    sinLeer: 7,
    recientes: Array.from({ length: 6 }, (_, i) => ({
      id: `prueba-${i + 1}`,
      botStatus: i % 3 === 0 ? 'with_contact' : i % 3 === 1 ? 'escalated' : 'open',
      visitorName: i === 4 ? null : `Cliente de prueba ${i + 1}`,
      ultimaActividad: `2026-03-10T${String(14 - i).padStart(2, '0')}:30:00.000Z`,
    })),
  },
  leads: {
    nuevosOtrasFuentes: 4,
    nuevosVisibles: 4,
    recientes: Array.from({ length: 4 }, (_, i) => ({
      id: `prueba-${i + 7}`,
      name: `Lead de prueba ${i + 1}`,
      source: null,
      createdAt: `2026-03-10T${String(15 - i * 2).padStart(2, '0')}:00:00.000Z`,
    })),
  },
});

const AVISO_DE_PRUEBA = (
  <p className="rounded-field border border-dashed border-admin-line px-3 py-2 text-xs font-semibold text-admin-ink">
    Laboratorio de desarrollo: todos los datos de esta página son de PRUEBA, no son métricas reales.
  </p>
);

export default async function AdminLabPage({
  searchParams,
}: {
  searchParams: Promise<{ forma?: string | string[] }>;
}) {
  if (!clientEnv.IS_DEV) notFound();

  // `?forma=lista|formulario|detalle` pinta solo esa forma de página de
  // referencia; sin parámetro, el banco completo.
  const { forma } = await searchParams;
  if (esForma(forma)) {
    const Forma = FORMAS[forma];
    return (
      <div className="admin-root contents">
        <AdminClientWrapper>
          <AdminFrame role="owner" email="prueba@ejemplo.test" avisosDeEjemplo={AVISOS_DE_PRUEBA}>
            <div className="space-y-4 lg:space-y-5">
              {AVISO_DE_PRUEBA}
              <Forma />
            </div>
          </AdminFrame>
        </AdminClientWrapper>
      </div>
    );
  }

  // El «hoy» de prueba cae en enero a propósito: es el caso difícil del eje de
  // fechas (cambio de año en la vista por meses y en la de 30 días).
  const finDePrueba = '2027-01-15';
  const anual = serieDePrueba(365, finDePrueba);
  // Filas de PRUEBA con la forma de las reales: un lead por fila; una factura con su importe.
  const hoyDePrueba = new Date(`${finDePrueba}T17:00:00Z`);
  const leadsDePrueba = anual.flatMap((dia, i) =>
    Array.from({ length: (i * 7 + 3) % 5 < 2 ? (i * 11) % 4 : 0 }, () => ({ fecha: `${dia.fecha}T15:00:00Z` })),
  );
  const facturasDePrueba = anual
    .filter((_, i) => i % 23 === 4)
    .map((dia, i) => ({ fecha: dia.fecha, valor: 450_000 + ((i * 7) % 5) * 380_000 }));
  const reciente = anual.slice(-90);
  const ult30 = sumarCommits(reciente, 30);
  const ant30 = sumarCommits(reciente.slice(0, 60), 30);

  // Mismo contrato que la portada real, con valores de PRUEBA.
  const resumen: ResumenDePortafolio = {
    totalRepos: 12,
    reposActivos: 4,
    commitsUltimos30Dias: ult30,
    variacionCommits30Dias: ant30 > 0 ? ((ult30 - ant30) / ant30) * 100 : null,
    rachaActual: 6,
    rachaMaxima: 21,
    lenguajePrincipal: LENGUAJES[0],
    lenguajesOrdenados: LENGUAJES,
    actividadReciente: reciente,
    actividadAnual: anual,
    commitsPorRepositorio: [
      { repo: 'prueba/portafolio', commits: 41 },
      { repo: 'prueba/robot-tablet', commits: 23 },
      { repo: 'prueba/api-leads', commits: 12 },
      { repo: 'prueba/scripts', commits: 5 },
    ],
  };

  return (
    <div className="admin-root contents">
      <AdminClientWrapper>
        <AdminFrame role="owner" email="prueba@ejemplo.test" avisosDeEjemplo={AVISOS_DE_PRUEBA}>
          <div className="space-y-4 lg:space-y-5">
            {AVISO_DE_PRUEBA}
            <PageHeader
              title="Laboratorio del panel"
              description="Banco de pruebas del lenguaje visual: la portada con datos de prueba y, debajo, los primitivos."
              actions={
                <AdminButton variant="primary" icon={<Plus size={18} className="shrink-0" />}>
                  Acción principal
                </AdminButton>
              }
            />
            <TableroPortafolio resumen={resumen} alcance={{ esteMes: 14, delta: 40 }} />
            <AccesosPortafolio
              modulos={[
                { nombre: 'Proyectos', href: '#proyectos', icono: FolderKanban, detalle: 'Crea, edita, publica y reordena los proyectos del sitio.', total: 22, unidad: ['proyecto', 'proyectos'] },
                { nombre: 'Skills', href: '#skills', icono: Gauge, detalle: 'Crea, edita, publica y reordena las skills.', total: 8, unidad: ['skill', 'skills'] },
                { nombre: 'Educación', href: '#educacion', icono: GraduationCap, detalle: 'Categorías de formación, cursos e insignias destacadas.' },
                { nombre: 'Contenido', href: '#contenido', icono: LayoutGrid, detalle: 'Servicios, tecnologías, timeline e intereses del perfil.' },
              ]}
              senales={{ leadsNuevos: 14, ticketsUrgentes: 2 }}
            />
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <AdminCard padding="normal">
                <SerieTemporalChart
                  nivel={2}
                  titulo="Leads recibidos"
                  subtitulo="Contactos nuevos por fecha de llegada, hora de Bogotá."
                  vistas={[
                    { clave: 'dia', etiqueta: 'Día', granularidad: 'dia', data: serieDiaria(leadsDePrueba, 30, hoyDePrueba) },
                    { clave: 'semana', etiqueta: 'Semana', granularidad: 'semana', data: serieSemanal(leadsDePrueba, 12, hoyDePrueba) },
                    { clave: 'mes', etiqueta: 'Mes', granularidad: 'mes', data: serieMensual(leadsDePrueba, 12, hoyDePrueba) },
                  ]}
                  unidad={['lead', 'leads']}
                  forma="area"
                />
              </AdminCard>
              <AdminCard padding="normal">
                <SerieTemporalChart
                  nivel={2}
                  titulo="Facturado por mes, COP"
                  subtitulo="Facturas vigentes por fecha de emisión. El mes en curso sigue abierto."
                  vistas={[{ clave: 'mes', etiqueta: 'Mes', granularidad: 'mes', data: serieMensual(facturasDePrueba, 12, hoyDePrueba) }]}
                  formato={{ tipo: 'moneda', moneda: 'COP' }}
                />
              </AdminCard>
            </div>
            <Muestrario />
          </div>
        </AdminFrame>
      </AdminClientWrapper>
    </div>
  );
}
