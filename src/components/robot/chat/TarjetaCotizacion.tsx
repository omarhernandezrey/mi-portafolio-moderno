'use client';

import { useTranslations } from 'next-intl';
import type { TarjetaCotizacion as DatosCotizacion } from '@/lib/bot/tarjetas';
import { EnlaceWhatsApp } from './enlaceWhatsApp';
import { BTN_PRIMARIO, CUERPO, ICONO, NOTA } from './estilos';

/** Inclusiones que se leen sin abrir nada: lo que el visitante compara con el precio. */
export const INCLUSIONES_VISIBLES = 3;

const ROTULO = `${NOTA} text-text-muted`;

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
 * Una cotización, en el orden en que se decide: servicio, precio, cómo se paga y cuánto tarda, qué incluye y qué no,
 * y al final la muestra y la llamada a la acción. El precio pesa por escala y negrita en la tinta del texto; el
 * primario queda para la acción, que es el único botón lleno de la tarjeta. Las primeras inclusiones van a la vista;
 * el resto y el dominio, en un `<details>` nativo. Los textos son los del servidor, sin reformular; solo los rótulos
 * son de la interfaz.
 */
export function TarjetaCotizacion({ tarjeta }: { tarjeta: DatosCotizacion }) {
  const t = useTranslations('common.robotChat');
  const visibles = tarjeta.incluye.slice(0, INCLUSIONES_VISIBLES);
  const resto = tarjeta.incluye.slice(INCLUSIONES_VISIBLES);
  const hayPlegable = resto.length > 0 || tarjeta.dominio !== null;
  return (
    <li data-testid="tarjeta-cotizacion" className="flex w-full flex-col gap-1 rounded-2xl border border-primary/20 bg-secondary-bg p-2">
      <div className="flex flex-col gap-0.5">
        <p className={`${CUERPO} break-words font-semibold text-text-main`}>{tarjeta.nombre}</p>
        <p className="break-words text-[length:calc(var(--pantalla-cuerpo)*1.35)] font-bold leading-[1.2] tabular-nums text-text-main">{tarjeta.precio}</p>
        {tarjeta.hasta !== null && <p className={`${ROTULO} tabular-nums`}>{t('cards.quote.upTo', { hasta: tarjeta.hasta })}</p>}
      </div>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-2 gap-y-0.5">
        <dt className={ROTULO}>{t('cards.quote.paymentLabel')}</dt>
        <dd className={`${CUERPO} break-words text-text-main`}>{tarjeta.pago}</dd>
        {tarjeta.plazo !== null && (
          <>
            <dt className={ROTULO}>{t('cards.quote.termLabel')}</dt>
            <dd className={`${CUERPO} break-words text-text-main`}>{tarjeta.plazo}</dd>
          </>
        )}
      </dl>
      {visibles.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <p className={ROTULO}>{t('cards.quote.includedLabel')}</p>
          <Lista elementos={visibles} />
        </div>
      )}
      {hayPlegable && (
        <details className="group/detalle">
          {/* `flex` quita el triángulo en Chrome y Firefox, pero Safari lo sigue pintando: se oculta y el estado lo
              dice el chevrón, igual en todos. Tinta apagada, como las acciones secundarias: el primario es de la
              llamada a la acción. */}
          <summary
            className={`flex min-h-[48px] [@media(pointer:fine)]:min-h-10 cursor-pointer items-center gap-1 rounded-lg ${NOTA} text-text-muted underline-offset-2 hover:text-text-main hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary [&::-webkit-details-marker]:hidden`}
          >
            {t('cards.quote.seeAll')}
            <svg {...ICONO} className="h-[1.1em] w-[1.1em] shrink-0 motion-safe:transition-transform group-open/detalle:rotate-180">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </summary>
          <div className="flex flex-col gap-1 pb-1">
            {resto.length > 0 && (
              <div className="flex flex-col gap-0.5">
                <p className={ROTULO}>{t('cards.quote.alsoIncluded')}</p>
                <Lista elementos={resto} />
              </div>
            )}
            {tarjeta.dominio !== null && <p className={`${NOTA} max-w-[65ch] break-words text-text-muted [text-wrap:pretty]`}>{tarjeta.dominio}</p>}
          </div>
        </details>
      )}
      {tarjeta.noIncluye.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <p className={ROTULO}>{t('cards.quote.notIncluded')}</p>
          <Lista elementos={tarjeta.noIncluye} />
        </div>
      )}
      {tarjeta.muestra !== null && <p className={`mt-0.5 ${NOTA} max-w-[65ch] break-words text-text-main [text-wrap:pretty]`}>{tarjeta.muestra}</p>}
      <EnlaceWhatsApp icono className={`${BTN_PRIMARIO} mt-0.5 w-full gap-1.5 py-1 text-center`} />
    </li>
  );
}
