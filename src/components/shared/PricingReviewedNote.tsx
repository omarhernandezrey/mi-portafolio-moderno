import { PRICING_LAST_REVIEWED_COP, PRICING_LAST_REVIEWED_USD } from '@/data/pricing-sources';

/** Línea discreta de trazabilidad para páginas de servicios y la calculadora. */
export default function PricingReviewedNote({ isEn }: { isEn: boolean }) {
  const revisado = isEn ? PRICING_LAST_REVIEWED_USD : PRICING_LAST_REVIEWED_COP;
  const label = new Intl.DateTimeFormat(isEn ? 'en' : 'es', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${revisado}-01T00:00:00`));

  return (
    <p className="py-6 text-center text-xs font-medium text-[color:var(--site-ink-faint)]">
      {isEn ? `Reference pricing last updated ${label}.` : `Precios de referencia actualizados a ${label}.`}
    </p>
  );
}
