'use client';

import { useTranslations } from 'next-intl';
import type { TarjetaCotizacion as DatosCotizacion } from '@/lib/bot/tarjetas';
import { CUERPO, ICONO, NOTA } from './estilos';

/** Lista de viñetas con los textos tal cual llegan. */
function Lista({ elementos }: { elementos: readonly string[] }) {
  return (
    <ul className={`list-disc pl-4 ${NOTA} text-text-main`}>
      {elementos.map((e, i) => (
        <li key={`${i}-${e}`} className="break-words">
          {e}
        </li>
      ))}
    </ul>
  );
}

/**
 * Una cotización: el precio es el dato principal. Lo demás (qué incluye, qué no, dominio, muestra) va en un
 * `<details>` nativo. Los textos son los del servidor, sin reformular.
 */
export function TarjetaCotizacion({ tarjeta }: { tarjeta: DatosCotizacion }) {
  const t = useTranslations('common.robotChat');
  const hayDetalle = tarjeta.incluye.length > 0 || tarjeta.noIncluye.length > 0 || tarjeta.dominio !== null || tarjeta.muestra !== null;
  return (
    <li data-testid="tarjeta-cotizacion" className="flex w-full flex-col gap-0.5 rounded-2xl border border-primary/20 bg-secondary-bg p-2">
      <p className={`${NOTA} break-words text-text-muted`}>{tarjeta.nombre}</p>
      <p className={`${CUERPO} break-words font-semibold tabular-nums text-text-main`}>{tarjeta.precio}</p>
      <p className={`flex flex-wrap gap-x-2 ${NOTA} text-text-main`}>
        <span>{t('cards.quote.payment', { pago: tarjeta.pago })}</span>
        {tarjeta.hasta !== null && <span>{t('cards.quote.upTo', { hasta: tarjeta.hasta })}</span>}
      </p>
      {tarjeta.plazo !== null && <p className={`${NOTA} break-words text-text-main`}>{t('cards.quote.term', { plazo: tarjeta.plazo })}</p>}
      {hayDetalle && (
        <details className="group/detalle">
          {/* `flex` quita el triángulo en Chrome y Firefox, pero Safari lo sigue pintando: se oculta y el estado lo
              dice el chevrón, igual en todos. */}
          <summary
            className={`flex min-h-[44px] [@media(pointer:fine)]:min-h-9 cursor-pointer items-center gap-1 rounded-lg ${NOTA} font-semibold text-primary underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden`}
          >
            {t('cards.quote.details')}
            <svg {...ICONO} className="h-[1.1em] w-[1.1em] shrink-0 motion-safe:transition-transform group-open/detalle:rotate-180">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="flex flex-col gap-1 pb-1">
            {tarjeta.incluye.length > 0 && <Lista elementos={tarjeta.incluye} />}
            {tarjeta.noIncluye.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <p className={`${NOTA} font-semibold text-text-main`}>{t('cards.quote.notIncluded')}</p>
                <Lista elementos={tarjeta.noIncluye} />
              </div>
            )}
            {tarjeta.dominio !== null && <p className={`${NOTA} break-words text-text-muted`}>{tarjeta.dominio}</p>}
            {tarjeta.muestra !== null && <p className={`${NOTA} break-words text-text-muted`}>{tarjeta.muestra}</p>}
          </div>
        </details>
      )}
    </li>
  );
}
