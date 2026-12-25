/**
 * Los 6 indicadores del bot en el mes (hora de Bogotá), cada uno con su
 * contexto. Sin dato, se dice «Sin datos»: nunca se inventa una cifra.
 */
import { CircleDollarSign, Gauge, MessagesSquare, Receipt, UserCheck, Wallet } from 'lucide-react';
import { KpiStrip, StatCard } from '@/components/admin/ui';
import type { Kpis, ValorConAnterior } from '@/lib/bot/admin';

/** Los centavos reales no se redondean a cero: «Menos de US$0.01». */
const usd = (v: number): string => (v > 0 && v < 0.01 ? 'Menos de US$0.01' : `US$${v.toFixed(2)}`);

/** Sin cambio no hay insignia: «El mes anterior: n.» ya da el contexto y un «0» junto al valor confunde. */
function variacion({ valor, anterior }: ValorConAnterior) {
  const diferencia = valor - anterior;
  if (diferencia === 0) return undefined;
  return {
    value: `${diferencia > 0 ? '+' : ''}${diferencia}`,
    direction: diferencia > 0 ? ('up' as const) : ('down' as const),
    label: 'Frente al mes anterior',
  };
}

const delMesAnterior = (n: number): string => `El mes anterior: ${n}.`;

export default function IndicadoresBot({ kpis }: { kpis: Kpis }) {
  const gastoConocido = Number.isFinite(kpis.gasto.usd);
  const porcentaje = Math.round(kpis.gasto.fraccion * 100);
  const tonoGasto = kpis.gasto.fraccion >= 0.9 ? 'danger' : kpis.gasto.fraccion >= 0.7 ? 'warning' : 'neutral';

  return (
    <KpiStrip label="Indicadores del bot en el mes" columns={3}>
      <StatCard
        title="Conversaciones del mes"
        value={String(kpis.conversaciones.valor)}
        icon={<MessagesSquare size={16} />}
        color="primary"
        trend={variacion(kpis.conversaciones)}
        description={delMesAnterior(kpis.conversaciones.anterior)}
      />
      <StatCard
        title="Con datos de contacto"
        value={String(kpis.conDatos.valor)}
        icon={<UserCheck size={16} />}
        color="neutral"
        trend={variacion(kpis.conDatos)}
        description={delMesAnterior(kpis.conDatos.anterior)}
      />
      <StatCard
        title="Tasa de captura"
        value={kpis.tasaCaptura === null ? 'Sin datos' : `${Math.round(kpis.tasaCaptura * 100)} %`}
        icon={<Gauge size={16} />}
        color="neutral"
        description={
          kpis.tasaCaptura === null
            ? 'Aún no hay conversaciones este mes.'
            : 'Conversaciones que dejaron celular o correo.'
        }
      />
      <StatCard
        title="Cotizaciones dadas"
        value={String(kpis.cotizaciones.valor)}
        icon={<Receipt size={16} />}
        color="neutral"
        trend={variacion(kpis.cotizaciones)}
        description={delMesAnterior(kpis.cotizaciones.anterior)}
      />
      <StatCard
        title="Gasto de la API"
        value={gastoConocido ? usd(kpis.gasto.usd) : 'Sin datos'}
        icon={<Wallet size={16} />}
        color={gastoConocido ? tonoGasto : 'neutral'}
        description={
          gastoConocido
            ? `${porcentaje} % del tope mensual de ${usd(kpis.gasto.topeUsd)}. Al llegar al tope responde el texto fijo.`
            : 'No se pudo sumar el gasto del mes.'
        }
      />
      <StatCard
        title="Costo por lead"
        value={kpis.costoPorLead === null || !gastoConocido ? 'Sin datos' : usd(kpis.costoPorLead)}
        icon={<CircleDollarSign size={16} />}
        color="neutral"
        description={
          kpis.costoPorLead === null
            ? 'Aún no hay conversaciones con datos este mes.'
            : 'Gasto de la API dividido entre las conversaciones con datos.'
        }
      />
    </KpiStrip>
  );
}
