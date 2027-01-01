'use client';

import { useLocale, useTranslations } from 'next-intl';
import { usePathname } from 'next/navigation';
import { track } from '@vercel/analytics';
import { FaWhatsapp } from 'react-icons/fa';
import { buildWhatsAppUrl, getIntentMessage, type Locale } from '@/config/whatsapp';

/** Quita el prefijo de idioma de la ruta (las reglas de contexto de WhatsApp no lo llevan). */
export const sinLocale = (ruta: string | null): string => (ruta ?? '').replace(/^\/(es|en)(?=\/|$)/, '') || '/';

/** URL de WhatsApp con el mensaje de contexto de la página actual: la misma para la cabecera, el error y las tarjetas. */
export function useWhatsApp() {
  const locale: Locale = useLocale() === 'en' ? 'en' : 'es';
  const pagina = sinLocale(usePathname());
  return {
    url: buildWhatsAppUrl(getIntentMessage(pagina, locale, 'service')),
    alPulsar: () => track('whatsapp_click', { intent: 'robot-chat', page: pagina }),
  };
}

/**
 * Enlace «Hablar con Omar por WhatsApp» (cadena `whatsappCta`), con el aviso de pestaña nueva. Con `icono`, lleva
 * delante el logotipo de la cabecera en la tinta del enlace (es decorativo: el nombre ya dice a dónde lleva).
 */
export function EnlaceWhatsApp({ className, icono = false }: { className: string; icono?: boolean }) {
  const t = useTranslations('common.robotChat');
  const { url, alPulsar } = useWhatsApp();
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`${t('whatsappCta')} (${t('whatsappHint')})`} onClick={alPulsar} className={className}>
      {icono && <FaWhatsapp size={18} aria-hidden="true" className="shrink-0" />}
      {t('whatsappCta')}
    </a>
  );
}
